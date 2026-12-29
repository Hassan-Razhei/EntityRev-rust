use laravel::auth::Authenticated;
use laravel::inertia::{self, Page};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::invalid;
use serde::Serialize;
use serde_json::{Value, json};

use crate::actions::media_recordings::{EventRecording, event_recordings_for_entity};
use crate::actions::reader::{self, ReaderNode, ReaderSibling, can_read, hierarchy, manuscript_pages, position_for};
use crate::actions::studio::editor::{
    StudioEntity, aggregate_content, find_node, nodes_for, resolve_entity, resolve_entity_by_id,
    resolve_entity_or_fail, sanitize_html,
};
use crate::models::{ReadingPosition, StudioEntityType, User};

#[laravel::query]
#[derive(Serialize)]
pub struct ReaderSearchFilters {
    #[default]
    #[validate(max_length(200))]
    pub q: String,
}

/// The entity fields the reader header needs.
#[derive(Serialize)]
struct ReaderEntityProps {
    id: Uuid,
    title: String,
    subtitle: Option<String>,
    copy_symbol: Option<String>,
    slug: String,
    entity_type: StudioEntityType,
    label: &'static str,
    is_media: bool,
    is_restricted: bool,
    stream_url: Option<String>,
    file_path: Option<String>,
    duration_ms: Option<i64>,
}

impl From<&StudioEntity> for ReaderEntityProps {
    fn from(entity: &StudioEntity) -> Self {
        Self {
            id: entity.id(),
            title: entity.title().to_owned(),
            subtitle: entity.subtitle().map(str::to_owned),
            copy_symbol: entity.copy_symbol().map(str::to_owned),
            slug: entity.slug().to_owned(),
            entity_type: entity.entity_type(),
            label: entity.entity_type().label(),
            is_media: entity.entity_type().is_media(),
            is_restricted: entity.is_restricted(),
            stream_url: entity.stream_url().map(str::to_owned),
            file_path: entity.file_path().map(str::to_owned),
            duration_ms: entity.duration_ms(),
        }
    }
}

#[derive(Serialize)]
struct ReaderPageProps {
    #[serde(rename = "type")]
    entity_kind: &'static str,
    entity: ReaderEntityProps,
    content: Option<Value>,
    html_content: String,
    is_full_view: bool,
    active_child_id: Option<Uuid>,
    active_slug: Option<String>,
    hierarchy: Vec<ReaderNode>,
    reading_position: Option<ReadingPosition>,
    siblings_content: Vec<ReaderSibling>,
    event_recordings: Vec<EventRecording>,
    title: String,
}

/// Public reading view for any of the four archivable entities.
pub async fn show(
    Params((entity_type, slug, child_id)): Params<(String, String, Option<String>)>,
    request: Request,
) -> laravel::Result<Page> {
    let user: Option<User> = request.user().await?;
    let entity_type = parse_entity_type(&entity_type)?;
    let entity = resolve_entity_or_fail(entity_type, &slug).await?;

    render_reader(entity_type, entity, child_id.as_deref(), user).await
}

/// The book reader, addressed by slug like the reference app's entity routes.
pub async fn book_show(
    Params((book, child_id)): Params<(String, Option<String>)>,
    request: Request,
) -> laravel::Result<Page> {
    let user: Option<User> = request.user().await?;
    let entity = resolve_entity(StudioEntityType::Book, &book).await?.or_abort(404)?;

    render_reader(StudioEntityType::Book, entity, child_id.as_deref(), user).await
}

/// Search inside one entity's content nodes.
pub async fn search(
    Authenticated(user): Authenticated<User>,
    Params((entity_type, slug)): Params<(String, String)>,
    Query(filters): Query<ReaderSearchFilters>,
) -> laravel::Result<Json<Value>> {
    let entity_type = parse_entity_type(&entity_type)?;
    let entity = resolve_entity_or_fail(entity_type, &slug).await?;

    if !can_read(&entity, Some(&user)) {
        laravel::abort!(404, "المصدر غير موجود.");
    }

    let query = filters.q.trim().to_owned();
    if query.is_empty() {
        return Ok(Json(json!({ "results": [], "count": 0, "query": "" })));
    }

    let needle = query.to_lowercase();
    let mut results = Vec::new();

    for node in nodes_for(&entity).await? {
        let text = node.plain_text.clone().unwrap_or_default();
        let matches = node.title.to_lowercase().contains(&needle) || text.to_lowercase().contains(&needle);

        if !matches {
            continue;
        }

        results.push(json!({
            "id": node.id,
            "slug": node.slug,
            "title": node.title,
            "snippet": snippet_for(&text, &needle),
            "timestamp": node.start_ms.map(|start_ms| start_ms as f64 / 1000.0),
            "page": node.page_number,
        }));
    }

    let count = results.len();

    Ok(Json(json!({ "results": results, "count": count, "query": query })))
}

#[laravel::input]
#[validate(authenticated)]
pub struct SavePositionInput {
    pub entity_id: Uuid,
    #[validate(max_length(50))]
    pub entity_type: String,
    #[validate(max_length(255))]
    pub node_slug: Option<String>,
    #[serde(default)]
    #[validate(min_value(0))]
    pub scroll_offset: i32,
    pub timestamp: Option<Decimal>,
}

/// Persist where the logged-in user stopped reading.
pub async fn save_position(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<SavePositionInput>,
) -> laravel::Result<Json<Value>> {
    let entity_type = parse_entity_type(&input.entity_type)?;
    let entity = resolve_entity_by_id(entity_type, input.entity_id)
        .await?
        .or_abort(404)?;

    if !can_read(&entity, Some(&user)) {
        laravel::abort!(404, "المصدر غير موجود.");
    }

    let node_slug = input
        .node_slug
        .as_deref()
        .map(str::trim)
        .filter(|slug| !slug.is_empty());
    if let Some(slug) = node_slug
        && !nodes_for(&entity).await?.iter().any(|node| node.slug == slug)
    {
        invalid!(node_slug => "المقطع المحدد غير موجود.");
    }

    reader::save_position(
        user.id,
        entity_type.value(),
        input.entity_id,
        node_slug.unwrap_or_default(),
        input.scroll_offset,
        input.timestamp,
    )
    .await?;

    Ok(Json(json!({ "message": "تم حفظ موضع القراءة" })))
}

async fn render_reader(
    entity_type: StudioEntityType,
    entity: StudioEntity,
    child_id: Option<&str>,
    user: Option<User>,
) -> laravel::Result<Page> {
    if !can_read(&entity, user.as_ref()) {
        laravel::abort!(404, "المصدر غير موجود.");
    }

    let nodes = nodes_for(&entity).await?;
    let active = match child_id {
        Some(identifier) => {
            let Some(node) = find_node(&nodes, identifier) else {
                laravel::abort!(404, "المقطع المحدد غير موجود.");
            };

            Some(node.clone())
        }
        None => None,
    };

    let html_content = match &active {
        Some(node) => sanitize_html(node.content()),
        None => aggregate_content(&nodes, entity_type),
    };

    let reading_position = match &user {
        Some(user) => position_for(user.id, entity_type.value(), entity.id()).await?,
        None => None,
    };

    let siblings_content = if entity_type == StudioEntityType::Manuscript {
        manuscript_pages(&nodes)
    } else {
        Vec::new()
    };
    let can_view_restricted = user
        .as_ref()
        .is_some_and(|user| user.is_active && user.can_view_restricted());
    let event_recordings = event_recordings_for_entity(&entity, can_view_restricted).await?;

    Ok(inertia::render(
        "Reader/Show",
        ReaderPageProps {
            entity_kind: entity_type.value(),
            title: format!("{} | القارئ", entity.title()),
            entity: ReaderEntityProps::from(&entity),
            content: active.as_ref().and_then(|node| node.content_json.clone()),
            html_content,
            is_full_view: active.is_none(),
            active_child_id: active.as_ref().map(|node| node.id),
            active_slug: active.as_ref().map(|node| node.slug.clone()),
            hierarchy: hierarchy(&nodes),
            reading_position,
            siblings_content,
            event_recordings,
        },
    ))
}

/// A snippet of `text` around the first match of `needle`, or its beginning.
fn snippet_for(text: &str, needle: &str) -> String {
    if text.is_empty() {
        return String::new();
    }

    let chars: Vec<char> = text.chars().collect();
    let lower = text.to_lowercase();
    let Some(byte_position) = lower.find(needle) else {
        return format!("{}...", chars.iter().take(100).collect::<String>());
    };

    let position = lower[..byte_position].chars().count();
    let start = position.saturating_sub(40);
    let end = (position + needle.chars().count() + 80).min(chars.len());

    let mut snippet: String = chars[start..end].iter().collect();
    if start > 0 {
        snippet = format!("...{snippet}");
    }
    if end < chars.len() {
        snippet.push_str("...");
    }

    snippet
}

fn parse_entity_type(value: &str) -> laravel::Result<StudioEntityType> {
    StudioEntityType::from_value(value).or_abort(404)
}
