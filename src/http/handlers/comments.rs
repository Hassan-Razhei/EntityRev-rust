use laravel::auth::Authenticated;
use laravel::db::Condition;
use laravel::inertia::{self, Page, props};
use laravel::model::{MorphType, create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid, invalid};
use serde::Serialize;

use crate::http::handlers::options::{entity_options, status_options};
use crate::models::{Audio, Book, Comment, CommentPolicy, CommentStatus, InteractionEntity, Manuscript, User, Video};

#[laravel::query]
#[derive(Serialize)]
pub struct CommentFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
    pub status: Option<CommentStatus>,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filters): Query<CommentFilters>,
) -> laravel::Result<Page> {
    let mut query = Comment::query()
        .filter(Comment::is_visible())
        .with((Comment::user, Comment::entity));

    if !user.is_super_admin() {
        query = query.filter(
            Comment::is_internal.eq(false)
                & (Comment::status.eq(CommentStatus::Approved) | Comment::user_id.eq(user.id)),
        );
    }
    if !user.can_view_restricted()
        && let Some(hidden) = restricted_interaction_condition().await?
    {
        query = query.filter(!hidden);
    }

    if !filters.q.is_empty() {
        query = query.filter(Comment::content.contains(&filters.q));
    }

    if let Some(status) = filters.status {
        query = query.filter(Comment::status.eq(status));
    }

    let comments = query
        .order_by(Comment::created_at.desc())
        .order_by(Comment::id.desc())
        .paginate(10)
        .await?;
    let mut payload = serde_json::to_value(&comments)?;
    if let Some(rows) = payload.get_mut("data").and_then(serde_json::Value::as_array_mut) {
        for (row, comment) in rows.iter_mut().zip(comments.items()) {
            redact_comment_entity(row, comment);
        }
    }

    Ok(inertia::render(
        "Comments/Index",
        props! { comments => payload, filters },
    ))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    Ok(inertia::render(
        "Comments/Create",
        props! {
            statuses => status_options(CommentStatus::ALL, CommentStatus::label),
            entities => entity_options(user.can_view_restricted()).await?,
            comments => comment_options(&user).await?,
        },
    ))
}

/// A visible comment that a new comment may reply to.
#[derive(Serialize)]
pub struct CommentOption {
    pub id: Uuid,
    pub entity_type: String,
    pub entity_id: Uuid,
    pub label: String,
}

async fn comment_options(user: &User) -> laravel::Result<Vec<CommentOption>> {
    let mut query = Comment::query().filter(Comment::is_visible()).with(Comment::user);
    if !user.is_super_admin() {
        query = query.filter(
            Comment::is_internal.eq(false)
                & (Comment::status.eq(CommentStatus::Approved) | Comment::user_id.eq(user.id)),
        );
    }
    if !user.can_view_restricted()
        && let Some(hidden) = restricted_interaction_condition().await?
    {
        query = query.filter(!hidden);
    }
    let comments = query
        .order_by(Comment::created_at.desc())
        .order_by(Comment::id.desc())
        .get()
        .await?;

    Ok(comments
        .into_iter()
        .map(|comment| {
            let excerpt: String = comment.content.chars().take(80).collect();
            let suffix = if comment.content.chars().count() > 80 {
                "…"
            } else {
                ""
            };

            CommentOption {
                id: comment.id,
                entity_type: comment.entity_type.name().to_owned(),
                entity_id: comment.entity_id,
                label: format!("{}: {}{}", comment.user.name, excerpt, suffix),
            }
        })
        .collect())
}

#[laravel::input(fills = Comment)]
#[validate(authenticated)]
pub struct NewComment {
    #[validate(required)]
    pub content: String,
    #[fill(skip)]
    #[validate(required, max_length(50))]
    pub entity_type: String,
    pub entity_id: Uuid,
    #[validate(exists(Comment::id))]
    pub parent_id: Option<Uuid>,
    #[validate(max_length(100))]
    pub anchor_id: Option<String>,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewComment>,
) -> laravel::Result<Redirect> {
    let Some(entity_type) = MorphType::<InteractionEntity>::parse(&input.entity_type) else {
        invalid!(entity_type => "نوع الكيان غير معروف.");
    };

    if !InteractionEntity::exists(entity_type, input.entity_id, user.can_view_restricted()).await? {
        invalid!(entity_id => "الكيان المحدد غير موجود.");
    }

    if let Some(parent_id) = input.parent_id
        && !is_parent_target(parent_id, entity_type, input.entity_id).await?
    {
        invalid!(parent_id => "التعليق الأب غير موجود أو لا ينتمي إلى الكيان نفسه.");
    }

    let comment = create!(Comment {
        user: &user,
        entity_type,
        ..input
    })
    .await?;

    Ok(redirect!(show, &comment).with("status", "تم إضافة التعليق بنجاح"))
}

pub async fn show(Authenticated(user): Authenticated<User>, mut comment: Comment) -> laravel::Result<Page> {
    ensure_visible(&comment)?;
    if !user.is_super_admin()
        && (comment.is_internal || (comment.status != CommentStatus::Approved && comment.user_id != user.id))
    {
        laravel::abort!(404, "التعليق غير موجود.");
    }
    let audience_filter = if user.is_super_admin() {
        None
    } else {
        Some(
            Comment::is_internal.eq(false)
                & (Comment::status.eq(CommentStatus::Approved) | Comment::user_id.eq(user.id)),
        )
    };
    let parent_filter = match &audience_filter {
        Some(filter) => Comment::is_visible() & filter.clone(),
        None => Comment::is_visible(),
    };
    let replies_filter = match &audience_filter {
        Some(filter) => Comment::is_visible() & filter.clone(),
        None => Comment::is_visible(),
    };
    comment
        .load((
            Comment::user,
            Comment::entity,
            Comment::parent.query(move |parent| parent.filter(parent_filter.clone())),
            Comment::replies.query(move |replies| replies.filter(replies_filter.clone())),
        ))
        .await?;

    if let Some(entity) = comment.entity.try_loaded()
        && entity.is_restricted().await?
        && !user.can_view_restricted()
    {
        laravel::abort!(404, "التعليق غير موجود.");
    }

    let mut payload = serde_json::to_value(&comment)?;
    redact_comment_entity(&mut payload, &comment);

    Ok(inertia::render("Comments/Show", props! { comment => payload }))
}

pub async fn edit(user: Authenticated<User>, comment: Comment) -> laravel::Result<Page> {
    ensure_visible(&comment)?;
    user.authorize(CommentPolicy::update, &comment).await?;

    Ok(inertia::render(
        "Comments/Edit",
        props! {
            comment,
            statuses => status_options(CommentStatus::ALL, CommentStatus::label),
        },
    ))
}

#[laravel::input(fills = Comment)]
#[validate(authorize(CommentPolicy::update, route("comment")))]
pub struct UpdateComment {
    #[validate(required)]
    pub content: String,
    pub status: Sometimes<CommentStatus>,
    pub is_internal: Sometimes<bool>,
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut comment: Comment,
    Valid(input): Valid<UpdateComment>,
) -> laravel::Result<Redirect> {
    ensure_visible(&comment)?;
    user.authorize(CommentPolicy::update, &comment).await?;

    let mut write = comment.update().content(input.content.clone());
    if user.is_super_admin() {
        if let Some(status) = input.status.present() {
            write = write.status(*status);
        }
        if let Some(is_internal) = input.is_internal.present() {
            write = write.is_internal(*is_internal);
        }
    }
    write.await?;

    Ok(redirect!(show, &comment).with("status", "تم تحديث التعليق بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut comment: Comment) -> laravel::Result<Redirect> {
    ensure_visible(&comment)?;
    user.authorize(CommentPolicy::delete, &comment).await?;

    update!(comment {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف التعليق بنجاح"))
}

fn ensure_visible(comment: &Comment) -> laravel::Result<()> {
    if comment.deleted_at.is_some() {
        laravel::abort!(404, "التعليق غير موجود.");
    }

    Ok(())
}

async fn is_parent_target(
    parent_id: Uuid,
    entity_type: MorphType<InteractionEntity>,
    entity_id: Uuid,
) -> laravel::Result<bool> {
    let parent = Comment::find(parent_id).await?;

    Ok(parent.is_some_and(|parent| {
        parent.deleted_at.is_none() && parent.entity_type == entity_type && parent.entity_id == entity_id
    }))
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
        let condition = Comment::entity_type.eq(entity_type) & Comment::entity_id.is_in(ids);
        hidden = Some(match hidden {
            Some(existing) => existing | condition,
            None => condition,
        });
    }

    Ok(hidden)
}

fn redact_comment_entity(value: &mut serde_json::Value, comment: &Comment) {
    let entity = comment.entity.try_loaded().map(|entity| {
        serde_json::json!({
            "id": entity.id().to_string(),
            "title": entity.title(),
            "entity_type": entity.type_value(),
        })
    });
    if let Some(object) = value.as_object_mut() {
        object.insert("entity".to_owned(), entity.unwrap_or(serde_json::Value::Null));
    }
}
