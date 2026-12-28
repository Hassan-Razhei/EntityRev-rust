use laravel::auth::Authenticated;
use laravel::db::Condition;
use laravel::inertia::{self, Page, props};
use laravel::model::{MorphType, create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid, invalid};
use serde::Serialize;

use crate::http::handlers::options::{entity_options, status_options};
use crate::models::{
    Audio, Book, ContentNode, InteractionEntity, Manuscript, Note, NoteHighlightColor, NotePolicy, User, UserPolicy,
    Video,
};

#[laravel::query]
#[derive(Serialize)]
pub struct NoteFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
    pub highlight_color: Option<NoteHighlightColor>,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filters): Query<NoteFilters>,
) -> laravel::Result<Page> {
    let mut query = Note::query()
        .filter(Note::is_visible())
        .with((Note::user, Note::entity));

    if !user.is_super_admin() {
        query = query.filter(Note::is_private.eq(false) | Note::user_id.eq(user.id));
    }
    if !user.can_view_restricted()
        && let Some(hidden) = restricted_interaction_condition().await?
    {
        query = query.filter(!hidden);
    }

    if !filters.q.is_empty() {
        query = query.filter(Note::content.contains(&filters.q) | Note::highlight_text.contains(&filters.q));
    }

    if let Some(color) = filters.highlight_color {
        query = query.filter(Note::highlight_color.eq(color));
    }

    let notes = query
        .order_by(Note::created_at.desc())
        .order_by(Note::id.desc())
        .paginate(10)
        .await?;
    let mut payload = serde_json::to_value(&notes)?;
    if let Some(rows) = payload.get_mut("data").and_then(serde_json::Value::as_array_mut) {
        for (row, note) in rows.iter_mut().zip(notes.items()) {
            redact_note_relations(row, note);
        }
    }

    Ok(inertia::render("Notes/Index", props! { notes => payload, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::save_research_notes, ()).await?;

    Ok(inertia::render(
        "Notes/Create",
        props! {
            colors => status_options(NoteHighlightColor::ALL, NoteHighlightColor::label),
            entities => entity_options(user.can_view_restricted()).await?,
        },
    ))
}

#[laravel::input(fills = Note)]
#[validate(authorize(UserPolicy::save_research_notes))]
pub struct NewNote {
    #[validate(required)]
    pub content: String,
    #[fill(skip)]
    #[validate(required, max_length(50))]
    pub entity_type: String,
    pub entity_id: Uuid,
    #[validate(exists(ContentNode::id))]
    pub node_id: Option<Uuid>,
    #[validate(max_length(100))]
    pub anchor_id: Option<String>,
    pub highlight_text: Option<String>,
    #[serde(default)]
    pub highlight_color: NoteHighlightColor,
    #[serde(default = "private_by_default")]
    pub is_private: bool,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewNote>,
) -> laravel::Result<Redirect> {
    let Some(entity_type) = MorphType::<InteractionEntity>::parse(&input.entity_type) else {
        invalid!(entity_type => "نوع الكيان غير معروف.");
    };

    if !InteractionEntity::exists(entity_type, input.entity_id, user.can_view_restricted()).await? {
        invalid!(entity_id => "الكيان المحدد غير موجود.");
    }

    if let Some(node_id) = input.node_id {
        let Some(node) = ContentNode::query()
            .filter(ContentNode::is_visible() & ContentNode::id.eq(node_id))
            .first()
            .await?
        else {
            invalid!(node_id => "عقدة المحتوى المحددة غير موجودة.");
        };
        if node.entity_type.value() != entity_type.name() || node.entity_id != input.entity_id {
            invalid!(node_id => "عقدة المحتوى لا تنتمي إلى الكيان المحدد.");
        }
    }

    let note = create!(Note {
        user: &user,
        entity_type,
        ..input
    })
    .await?;

    Ok(redirect!(show, &note).with("status", "تم إضافة الملاحظة بنجاح"))
}

pub async fn show(Authenticated(user): Authenticated<User>, mut note: Note) -> laravel::Result<Page> {
    ensure_visible(&note)?;
    ensure_readable(&user, &note)?;
    note.load((
        Note::user,
        Note::entity,
        Note::node.query(|node| node.filter(ContentNode::is_visible())),
    ))
    .await?;

    if let Some(entity) = note.entity.try_loaded()
        && entity.is_restricted().await?
        && !user.can_view_restricted()
    {
        laravel::abort!(404, "الملاحظة غير موجودة.");
    }

    let mut payload = serde_json::to_value(&note)?;
    redact_note_relations(&mut payload, &note);

    Ok(inertia::render("Notes/Show", props! { note => payload }))
}

pub async fn edit(Authenticated(user): Authenticated<User>, note: Note) -> laravel::Result<Page> {
    ensure_visible(&note)?;
    user.authorize(NotePolicy::update, &note).await?;

    Ok(inertia::render(
        "Notes/Edit",
        props! {
            note,
            colors => status_options(NoteHighlightColor::ALL, NoteHighlightColor::label),
        },
    ))
}

#[laravel::input(fills = Note)]
#[validate(authorize(NotePolicy::update, route("note")))]
pub struct UpdateNote {
    #[validate(required)]
    pub content: String,
    pub highlight_text: Sometimes<Option<String>>,
    pub highlight_color: Sometimes<NoteHighlightColor>,
    pub is_private: Sometimes<bool>,
}

pub async fn update(mut note: Note, Valid(input): Valid<UpdateNote>) -> laravel::Result<Redirect> {
    ensure_visible(&note)?;

    update!(note { ..input }).await?;

    Ok(redirect!(show, &note).with("status", "تم تحديث الملاحظة بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut note: Note) -> laravel::Result<Redirect> {
    ensure_visible(&note)?;
    user.authorize(NotePolicy::delete, &note).await?;

    update!(note {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف الملاحظة بنجاح"))
}

fn ensure_visible(note: &Note) -> laravel::Result<()> {
    if note.deleted_at.is_some() {
        laravel::abort!(404, "الملاحظة غير موجودة.");
    }

    Ok(())
}

/// Private notes stay between their author and the super admin.
fn ensure_readable(user: &User, note: &Note) -> laravel::Result<()> {
    if note.is_private && note.user_id != user.id && !user.is_super_admin() {
        laravel::abort!(404, "الملاحظة غير موجودة.");
    }

    Ok(())
}

fn private_by_default() -> bool {
    true
}

async fn restricted_interaction_condition() -> laravel::Result<Option<Condition>> {
    let mut hidden: Option<Condition> = None;
    let groups: [(&'static str, Vec<Uuid>); 4] = [
        (
            "book",
            Book::query()
                .filter(Book::is_restricted.eq(true))
                .pluck(Book::id)
                .await?,
        ),
        (
            "manuscript",
            Manuscript::query()
                .filter(Manuscript::is_restricted.eq(true))
                .pluck(Manuscript::id)
                .await?,
        ),
        (
            "audio",
            Audio::query()
                .filter(Audio::is_restricted.eq(true))
                .pluck(Audio::id)
                .await?,
        ),
        (
            "video",
            Video::query()
                .filter(Video::is_restricted.eq(true))
                .pluck(Video::id)
                .await?,
        ),
    ];

    for (entity_type, ids) in groups {
        let Some(entity_type) = MorphType::<InteractionEntity>::parse(entity_type) else {
            continue;
        };
        if ids.is_empty() {
            continue;
        }
        let condition = Note::entity_type.eq(entity_type) & Note::entity_id.is_in(ids);
        hidden = Some(match hidden {
            Some(existing) => existing | condition,
            None => condition,
        });
    }

    Ok(hidden)
}

fn redact_note_relations(value: &mut serde_json::Value, note: &Note) {
    let entity = note.entity.try_loaded().map(|entity| {
        serde_json::json!({
            "id": entity.id().to_string(),
            "title": entity.title(),
            "entity_type": entity.type_value(),
        })
    });
    let node = note
        .node
        .try_loaded()
        .and_then(Option::as_ref)
        .map(|node| serde_json::json!({"id": node.id.to_string(), "title": node.title}));
    if let Some(object) = value.as_object_mut() {
        object.insert("entity".to_owned(), entity.unwrap_or(serde_json::Value::Null));
        object.insert("node".to_owned(), node.unwrap_or(serde_json::Value::Null));
    }
}
