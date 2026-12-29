use std::collections::{BTreeMap, HashMap};

use laravel::auth::Authenticated;
use laravel::inertia::{self, Page};
use laravel::model::update;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::{Value, json};

use crate::actions::manuscript_viewer::{ViewerManuscript, siblings_for};
use crate::actions::media_recordings::{EventRecording, event_recordings_for_entity};
use crate::actions::studio::editor::{
    SaveFailure, SaveMode, SavePayload, StudioEntity, StudioEntityProps, VersionSummary, aggregate_content,
    branch_content, count_versions, find_node, find_version, nodes_for, resolve_entity_or_fail_for, restore_payload,
    sanitize_html, save_node, version_summaries,
};
use crate::actions::studio::full_save::{self, FullSaveFailure, FullSavePayload, SegmentPayload};
use crate::http::handlers::studio::responses::{lock_conflict, status_json};
use crate::models::{ContentNode, ContentNodeKind, StudioEntityType, User};

#[laravel::input]
#[validate(authenticated)]
pub struct SaveNodeInput {
    pub content: Option<Value>,
    pub html_content: Option<String>,
    pub json_content: Option<Value>,
    pub plain_text: Option<String>,
    pub footnotes: Option<Value>,
    #[validate(max_length(255))]
    pub title: Option<String>,
    #[validate(max_length(100))]
    pub lock_token: Option<String>,
    #[validate(max_length(100))]
    pub document_lock_token: Option<String>,
    #[validate(one_of("autosave", "milestone"))]
    pub save_mode: Option<String>,
    #[validate(max_length(1000))]
    pub summary: Option<String>,
    #[validate(max_length(1000))]
    pub change_summary: Option<String>,
    #[validate(max_length(100))]
    pub lock_node_id: Option<Uuid>,
    pub base_content_hashes: Option<HashMap<String, Option<String>>>,
    #[serde(default)]
    pub segments: Vec<SegmentInput>,
}

#[laravel::input]
pub struct SegmentInput {
    pub id: Uuid,
    pub title: Option<String>,
    pub json: Option<Value>,
    pub footnotes: Option<Value>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct RestoreVersionInput {
    #[validate(max_length(100))]
    pub lock_token: Option<String>,
}

/// One node of the editor's tree, without its full content.
#[derive(Serialize)]
pub struct NodeSummary {
    pub id: Uuid,
    pub parent_id: Option<Uuid>,
    pub title: String,
    pub slug: String,
    pub node_type: ContentNodeKind,
    pub node_type_label: &'static str,
    pub order: i32,
    pub depth: i32,
    pub is_leaf: bool,
    pub start_ms: Option<i64>,
    pub end_ms: Option<i64>,
    pub content_hash: Option<String>,
}

impl From<&ContentNode> for NodeSummary {
    fn from(node: &ContentNode) -> Self {
        Self {
            id: node.id,
            parent_id: node.parent_id,
            title: node.title.clone(),
            slug: node.slug.clone(),
            node_type: node.node_type,
            node_type_label: node.node_type.label(),
            order: node.order,
            depth: node.depth,
            is_leaf: node.is_leaf,
            start_ms: node.start_ms,
            end_ms: node.end_ms,
            content_hash: node.content_hash.clone(),
        }
    }
}

#[derive(Serialize)]
pub struct NodeTypeOption {
    pub value: ContentNodeKind,
    pub label: &'static str,
}

/// One entry of the visual map the studio uses to render and validate node kinds.
#[derive(Serialize)]
pub struct VisualMapEntry {
    pub tag: String,
    pub behavior: &'static str,
    pub label: &'static str,
}

/// The node kinds an entity may add, for the editor's type menu.
pub fn node_type_options(entity_type: StudioEntityType) -> Vec<NodeTypeOption> {
    entity_type
        .allowed_node_types()
        .iter()
        .map(|kind| NodeTypeOption {
            value: *kind,
            label: kind.label(),
        })
        .collect()
}

/// The visual map of every node kind the entity is allowed to add.
pub fn visual_map(entity_type: StudioEntityType) -> BTreeMap<&'static str, VisualMapEntry> {
    entity_type
        .allowed_node_types()
        .iter()
        .map(|kind| {
            (
                kind.value(),
                VisualMapEntry {
                    tag: format!("h{}", kind.heading_level()),
                    behavior: kind.visual_behavior(),
                    label: kind.label(),
                },
            )
        })
        .collect()
}

#[derive(Serialize)]
struct StudioPageProps {
    entity: StudioEntityProps,
    nodes: Vec<NodeSummary>,
    content_node: Option<ContentNode>,
    editor_content: String,
    full_content: String,
    is_full_view: bool,
    active_child_id: Option<Uuid>,
    content_versions: Vec<VersionSummary>,
    content_versions_count: i64,
    node_types: Vec<NodeTypeOption>,
    visual_map: BTreeMap<&'static str, VisualMapEntry>,
    manuscript: Option<ViewerManuscript>,
    siblings: Vec<ViewerManuscript>,
    event_recordings: Vec<EventRecording>,
    title: String,
}

/// Render the editor for one entity, either the whole document or one node.
pub async fn show(
    Authenticated(mut user): Authenticated<User>,
    Params((entity_type, slug, child_id)): Params<(String, String, Option<String>)>,
) -> laravel::Result<Page> {
    let entity_type = parse_entity_type(&entity_type)?;
    let entity = resolve_entity_or_fail_for(entity_type, &slug, &user).await?;
    let nodes = nodes_for(&entity).await?;
    let event_recordings = event_recordings_for_entity(&entity, user.can_view_restricted()).await?;

    let (manuscript, siblings) = match &entity {
        StudioEntity::Manuscript(manuscript) => (
            Some(ViewerManuscript::new(manuscript, &nodes)),
            siblings_for(manuscript, user.can_view_restricted()).await?,
        ),
        _ => (None, Vec::new()),
    };

    let requested = child_id.as_deref().filter(|id| *id != "full");
    let active = match requested {
        Some(identifier) => {
            let Some(node) = find_node(&nodes, identifier).cloned() else {
                laravel::abort!(404, "عقدة المحتوى غير موجودة.");
            };
            Some(node)
        }
        None => nodes.first().cloned(),
    };

    let is_full_view = requested.is_none();
    let content_node = if is_full_view {
        None
    } else {
        active.clone().map(|mut node| {
            if let Some(html) = node.content_html.as_deref() {
                node.content_html = Some(sanitize_html(html));
            }

            node
        })
    };
    let full_content = aggregate_content(&nodes, entity_type);
    let editor_content = match &content_node {
        Some(node) if entity_type.is_media() => sanitize_html(node.content()),
        Some(node) => branch_content(&nodes, node.id),
        None => full_content.clone(),
    };

    let (content_versions, content_versions_count) = match &content_node {
        Some(node) => (version_summaries(node.id).await?, count_versions(node.id).await?),
        None => (Vec::new(), 0),
    };

    update!(user {
        last_studio_type: entity_type.value(),
        last_studio_slug: &slug,
        last_studio_child_id: content_node.as_ref().map(|node| node.id.to_string()),
    })
    .await?;

    Ok(inertia::render(
        "Studio/Show",
        StudioPageProps {
            entity: StudioEntityProps::from(&entity),
            nodes: nodes.iter().map(NodeSummary::from).collect(),
            content_node,
            editor_content,
            full_content,
            is_full_view,
            active_child_id: if is_full_view { None } else { active.map(|node| node.id) },
            content_versions,
            content_versions_count,
            node_types: node_type_options(entity_type),
            visual_map: visual_map(entity_type),
            manuscript,
            siblings,
            event_recordings,
            title: format!("{} | استوديو الكيان", entity.title()),
        },
    ))
}

/// Save one content node.
pub async fn save(
    Authenticated(user): Authenticated<User>,
    Params((entity_type, slug, child_id)): Params<(String, String, String)>,
    Valid(input): Valid<SaveNodeInput>,
) -> laravel::Result<Response> {
    if child_id == "full" {
        return save_full_document(&user, &entity_type, &slug, input).await;
    }

    let entity_type = parse_entity_type(&entity_type)?;
    let entity = resolve_entity_or_fail_for(entity_type, &slug, &user).await?;
    let nodes = nodes_for(&entity).await?;
    let Some(node) = find_node(&nodes, &child_id).cloned() else {
        laravel::abort!(404, "عقدة المحتوى غير موجودة.");
    };

    let save_mode = SaveMode::from_value(input.save_mode.as_deref());
    let result = save_node(
        node,
        payload_from(&input),
        input.lock_token.clone(),
        save_mode,
        Some(user.id),
        true,
    )
    .await;

    match result {
        Ok(result) => {
            let nodes = nodes_for(&entity).await?;

            Ok(Json(json!({
                "message": "تم الحفظ بنجاح",
                "last_saved": Timestamp::from(laravel::now()),
                "revision": result.revision,
                "full_content": aggregate_content(&nodes, entity_type),
            }))
            .into_response())
        }
        Err(SaveFailure::Lock(conflict)) => Ok(lock_conflict(conflict)),
        Err(SaveFailure::Error(error)) => Err(error),
    }
}

/// Save the whole document in one request, distributing it back over the nodes.
pub async fn save_full(
    Authenticated(user): Authenticated<User>,
    Params((entity_type, slug)): Params<(String, String)>,
    Valid(input): Valid<SaveNodeInput>,
) -> laravel::Result<Response> {
    save_full_document(&user, &entity_type, &slug, input).await
}

/// The shared body of every full-view save, reached with or without a `full` child id.
async fn save_full_document(
    user: &User,
    entity_type: &str,
    slug: &str,
    input: SaveNodeInput,
) -> laravel::Result<Response> {
    let entity_type = parse_entity_type(entity_type)?;
    let entity = resolve_entity_or_fail_for(entity_type, slug, user).await?;
    let user_id = user.id;
    let nodes = nodes_for(&entity).await?;

    let payload = FullSavePayload {
        html: html_from(&input),
        json_content: input
            .content
            .as_ref()
            .and_then(|content| content.get("json"))
            .cloned()
            .or_else(|| input.json_content.clone()),
        footnotes: input.footnotes.clone(),
        segments: input
            .segments
            .iter()
            .map(|segment| SegmentPayload {
                id: segment.id,
                title: segment.title.clone(),
                json: segment.json.clone(),
                footnotes: segment.footnotes.clone(),
            })
            .collect(),
        lock_token: input.lock_token.clone(),
        lock_node_id: input.lock_node_id,
        document_lock_token: input.document_lock_token.clone().unwrap_or_default(),
        base_content_hashes: input.base_content_hashes.clone().unwrap_or_default(),
        save_mode: SaveMode::from_value(input.save_mode.as_deref()),
    };

    if payload.document_lock_token.is_empty() {
        return Ok(status_json(
            423,
            json!({
                "message": "document_lock_token مطلوب لحفظ العرض الكامل.",
                "code": "lock_conflict",
                "locked_by": Value::Null,
                "expires_at": Value::Null,
            }),
        ));
    }

    let result = full_save::save_full(&entity, &nodes, payload, user_id).await;

    match result {
        Ok(result) => {
            let nodes = nodes_for(&entity).await?;

            Ok(Json(json!({
                "message": "تم الحفظ بنجاح",
                "updated_count": result.updated_count,
                "revisions": result.revisions,
                "last_saved": Timestamp::from(laravel::now()),
                "full_content": aggregate_content(&nodes, entity_type),
            }))
            .into_response())
        }
        Err(FullSaveFailure::Lock(conflict)) => Ok(lock_conflict(conflict)),
        Err(FullSaveFailure::Rejected {
            status,
            message,
            code,
            stale_nodes,
        }) => Ok(status_json(
            status,
            json!({
                "message": message,
                "code": code,
                "stale_nodes": stale_nodes,
            }),
        )),
        Err(FullSaveFailure::Error(error)) => Err(error),
    }
}

/// List an node's revision summaries as JSON.
pub async fn versions(
    Authenticated(user): Authenticated<User>,
    Params((entity_type, slug, child_id)): Params<(String, String, String)>,
) -> laravel::Result<Json<Value>> {
    let node = resolve_node(&entity_type, &slug, &child_id, &user).await?;

    Ok(Json(json!({
        "contentVersions": version_summaries(node.id).await?,
        "contentVersionsCount": count_versions(node.id).await?,
    })))
}

/// Return one revision by its stable version number.
pub async fn show_version(
    Authenticated(user): Authenticated<User>,
    Params((entity_type, slug, child_id, version_number)): Params<(String, String, String, i32)>,
) -> laravel::Result<Json<Value>> {
    let node = resolve_node(&entity_type, &slug, &child_id, &user).await?;
    let Some(revision) = find_version(node.id, version_number).await? else {
        laravel::abort!(404, "الإصدار المطلوب غير موجود.");
    };

    Ok(Json(json!({
        "version_number": revision.version_number,
        "created_at": revision.created_at,
        "change_summary": revision.change_summary,
        "title": revision.title,
        "content_html": revision.content_html,
        "content_json": revision.content_json,
        "plain_text": revision.plain_text,
        "word_count": revision.word_count,
        "char_count": revision.char_count,
        "content_hash": revision.content_hash,
    })))
}

/// Restore a node to one of its revisions.
pub async fn restore(
    Authenticated(user): Authenticated<User>,
    Params((entity_type, slug, child_id, version_number)): Params<(String, String, String, i32)>,
    Valid(input): Valid<RestoreVersionInput>,
) -> laravel::Result<Response> {
    let node = resolve_node(&entity_type, &slug, &child_id, &user).await?;
    let Some(revision) = find_version(node.id, version_number).await? else {
        laravel::abort!(404, "الإصدار المطلوب غير موجود.");
    };

    let result = save_node(
        node,
        restore_payload(&revision),
        input.lock_token.clone(),
        SaveMode::Milestone,
        Some(user.id),
        true,
    )
    .await;

    match result {
        Ok(result) => Ok(Json(json!({
            "message": "تم استرجاع النسخة بنجاح",
            "restored_content": result.node.content_html,
            "version_number": revision.version_number,
        }))
        .into_response()),
        Err(SaveFailure::Lock(conflict)) => Ok(lock_conflict(conflict)),
        Err(SaveFailure::Error(error)) => Err(error),
    }
}

async fn resolve_node(entity_type: &str, slug: &str, child_id: &str, user: &User) -> laravel::Result<ContentNode> {
    let entity_type = parse_entity_type(entity_type)?;
    let entity = resolve_entity_or_fail_for(entity_type, slug, user).await?;
    let nodes = nodes_for(&entity).await?;

    match find_node(&nodes, child_id) {
        Some(node) => Ok(node.clone()),
        None => laravel::abort!(404, "عقدة المحتوى غير موجودة."),
    }
}

pub fn parse_entity_type(value: &str) -> laravel::Result<StudioEntityType> {
    match StudioEntityType::from_value(value) {
        Some(entity_type) => Ok(entity_type),
        None => laravel::abort!(404, "نوع الكيان غير صالح."),
    }
}

fn payload_from(input: &SaveNodeInput) -> SavePayload {
    let mut payload = SavePayload::default();

    match &input.content {
        Some(Value::Object(content)) => {
            payload.content_html = content.get("html").and_then(Value::as_str).map(str::to_owned);
            payload.content_json = content.get("json").cloned();
            payload.plain_text = content.get("text").and_then(Value::as_str).map(str::to_owned);
        }
        Some(Value::String(html)) => payload.content_html = Some(html.clone()),
        Some(Value::Null) | None => payload.content_html = input.html_content.clone(),
        Some(_) => {}
    }

    if payload.content_json.is_none() {
        payload.content_json = input.json_content.clone();
    }
    if payload.plain_text.is_none() {
        payload.plain_text = input.plain_text.clone();
    }

    payload.footnotes = input.footnotes.clone();
    payload.title = input.title.clone();
    payload.summary = input.summary.clone().or_else(|| input.change_summary.clone());

    payload
}

fn html_from(input: &SaveNodeInput) -> Option<String> {
    match &input.content {
        Some(Value::Object(content)) => content.get("html").and_then(Value::as_str).map(str::to_owned),
        Some(Value::String(html)) => Some(html.clone()),
        Some(Value::Null) | None => input.html_content.clone(),
        Some(_) => None,
    }
}
