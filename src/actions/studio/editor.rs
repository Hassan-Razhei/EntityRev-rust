use laravel::db;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::OrAbort;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::actions::studio::locks::{LockConflict, LockFailure, assert_studio_lock};
use crate::models::{Audio, Book, ContentNode, ContentNodeKind, Manuscript, NodeRevision, StudioEntityType, Video};

/// One of the four archivable entities the studio edits.
#[derive(Clone, Debug)]
pub enum StudioEntity {
    Book(Book),
    Manuscript(Manuscript),
    Audio(Audio),
    Video(Video),
}

impl StudioEntity {
    pub fn id(&self) -> Uuid {
        match self {
            Self::Book(book) => book.id,
            Self::Manuscript(manuscript) => manuscript.id,
            Self::Audio(audio) => audio.id,
            Self::Video(video) => video.id,
        }
    }

    pub fn title(&self) -> &str {
        match self {
            Self::Book(book) => &book.title,
            Self::Manuscript(manuscript) => &manuscript.title,
            Self::Audio(audio) => &audio.title,
            Self::Video(video) => &video.title,
        }
    }

    pub fn slug(&self) -> &str {
        match self {
            Self::Book(book) => &book.slug,
            Self::Manuscript(manuscript) => &manuscript.slug,
            Self::Audio(audio) => &audio.slug,
            Self::Video(video) => &video.slug,
        }
    }

    pub fn entity_type(&self) -> StudioEntityType {
        match self {
            Self::Book(_) => StudioEntityType::Book,
            Self::Manuscript(_) => StudioEntityType::Manuscript,
            Self::Audio(_) => StudioEntityType::Audio,
            Self::Video(_) => StudioEntityType::Video,
        }
    }

    /// The recording length in milliseconds, for media entities only.
    pub fn duration_ms(&self) -> Option<i64> {
        match self {
            Self::Audio(audio) => Some(audio.duration_ms),
            Self::Video(video) => Some(video.duration_ms),
            Self::Book(_) | Self::Manuscript(_) => None,
        }
    }

    /// The playback URL, for media entities only.
    pub fn stream_url(&self) -> Option<&str> {
        match self {
            Self::Audio(audio) => audio.stream_url.as_deref(),
            Self::Video(video) => video.stream_url.as_deref(),
            Self::Book(_) | Self::Manuscript(_) => None,
        }
    }

    /// The stored media file path, for media entities only.
    pub fn file_path(&self) -> Option<&str> {
        match self {
            Self::Audio(audio) => audio.file_path.as_deref(),
            Self::Video(video) => video.file_path.as_deref(),
            Self::Book(_) | Self::Manuscript(_) => None,
        }
    }

    /// Whether reading the entity's content needs a privileged account.
    pub fn is_restricted(&self) -> bool {
        match self {
            Self::Book(book) => book.is_restricted,
            Self::Manuscript(manuscript) => manuscript.is_restricted,
            Self::Audio(audio) => audio.is_restricted,
            Self::Video(video) => video.is_restricted,
        }
    }
}

/// The uniform entity shape the editor page receives.
#[derive(Serialize)]
pub struct StudioEntityProps {
    pub id: Uuid,
    pub entity_type: StudioEntityType,
    pub title: String,
    pub slug: String,
    pub label: &'static str,
    pub is_media: bool,
    pub duration_ms: Option<i64>,
    pub stream_url: Option<String>,
    pub file_path: Option<String>,
}

impl From<&StudioEntity> for StudioEntityProps {
    fn from(entity: &StudioEntity) -> Self {
        Self {
            id: entity.id(),
            entity_type: entity.entity_type(),
            title: entity.title().to_owned(),
            slug: entity.slug().to_owned(),
            label: entity.entity_type().label(),
            is_media: entity.entity_type().is_media(),
            duration_ms: entity.duration_ms(),
            stream_url: entity.stream_url().map(str::to_owned),
            file_path: entity.file_path().map(str::to_owned),
        }
    }
}

/// Find the entity named by a studio URL segment.
pub async fn resolve_entity(entity_type: StudioEntityType, slug: &str) -> laravel::Result<Option<StudioEntity>> {
    Ok(match entity_type {
        StudioEntityType::Book => Book::query()
            .filter(Book::is_visible() & Book::slug.eq(slug))
            .first()
            .await?
            .map(StudioEntity::Book),
        StudioEntityType::Manuscript => Manuscript::query()
            .filter(Manuscript::is_visible() & Manuscript::slug.eq(slug))
            .first()
            .await?
            .map(StudioEntity::Manuscript),
        StudioEntityType::Audio => Audio::query()
            .filter(Audio::is_visible() & Audio::slug.eq(slug))
            .first()
            .await?
            .map(StudioEntity::Audio),
        StudioEntityType::Video => Video::query()
            .filter(Video::is_visible() & Video::slug.eq(slug))
            .first()
            .await?
            .map(StudioEntity::Video),
    })
}

/// Find an entity by its primary key.
pub async fn resolve_entity_by_id(entity_type: StudioEntityType, id: Uuid) -> laravel::Result<Option<StudioEntity>> {
    Ok(match entity_type {
        StudioEntityType::Book => Book::query()
            .filter(Book::is_visible() & Book::id.eq(id))
            .first()
            .await?
            .map(StudioEntity::Book),
        StudioEntityType::Manuscript => Manuscript::query()
            .filter(Manuscript::is_visible() & Manuscript::id.eq(id))
            .first()
            .await?
            .map(StudioEntity::Manuscript),
        StudioEntityType::Audio => Audio::query()
            .filter(Audio::is_visible() & Audio::id.eq(id))
            .first()
            .await?
            .map(StudioEntity::Audio),
        StudioEntityType::Video => Video::query()
            .filter(Video::is_visible() & Video::id.eq(id))
            .first()
            .await?
            .map(StudioEntity::Video),
    })
}

/// Find the entity or respond with a 404.
pub async fn resolve_entity_or_fail(entity_type: StudioEntityType, slug: &str) -> laravel::Result<StudioEntity> {
    resolve_entity(entity_type, slug).await?.or_abort(404)
}

/// Every visible content node of an entity, in reading order.
pub async fn nodes_for(entity: &StudioEntity) -> laravel::Result<Vec<ContentNode>> {
    let mut nodes = ContentNode::query()
        .filter(
            ContentNode::is_visible()
                & ContentNode::entity_type.eq(entity.entity_type())
                & ContentNode::entity_id.eq(entity.id()),
        )
        .order_by(ContentNode::order)
        .order_by(ContentNode::created_at)
        .get()
        .await?;

    sort_nodes(&mut nodes, entity.entity_type());

    Ok(nodes)
}

/// Media nodes read in recording order, everything else in tree order.
fn sort_nodes(nodes: &mut [ContentNode], entity_type: StudioEntityType) {
    if entity_type.is_media() {
        nodes.sort_by_key(|node| (node.start_ms.is_none(), node.start_ms.unwrap_or_default(), node.order));
    }
}

/// Find a node by UUID or slug inside an entity's tree.
pub fn find_node<'a>(nodes: &'a [ContentNode], identifier: &str) -> Option<&'a ContentNode> {
    if let Ok(id) = identifier.parse::<Uuid>()
        && let Some(node) = nodes.iter().find(|node| node.id == id)
    {
        return Some(node);
    }

    nodes.iter().find(|node| node.slug == identifier)
}

/// The marker and body the editor shows for one node.
pub fn render_node(node: &ContentNode) -> String {
    let level = node.node_type.heading_level();
    let tag = format!("h{level}");
    let mut html = format!(
        "<{tag} class=\"structure-marker\" data-segment-link=\"true\" data-id=\"{}\" data-content-hash=\"{}\" data-type=\"{}\"",
        node.id,
        node.content_hash.as_deref().unwrap_or_default(),
        node.node_type.value(),
    );

    if let Some(start_ms) = node.start_ms {
        html.push_str(&format!(" data-start-time=\"{}\"", start_ms as f64 / 1000.0));
    }

    html.push('>');
    html.push_str(&escape_html(&node.title));
    html.push_str(&format!("</{tag}>"));
    html.push_str(node.content());
    html.push_str("<p><br/></p>");

    html
}

/// A node together with all of its descendants, depth first.
pub fn branch_content(nodes: &[ContentNode], root_id: Uuid) -> String {
    let Some(root) = nodes.iter().find(|node| node.id == root_id) else {
        return String::new();
    };

    let mut html = String::new();
    render_branch(nodes, root, &mut html);
    html
}

/// The whole transcript: the tree for book-like entities, reading order for media.
pub fn aggregate_content(nodes: &[ContentNode], entity_type: StudioEntityType) -> String {
    if entity_type.is_media() {
        return nodes.iter().map(render_node).collect();
    }

    let mut html = String::new();
    for root in nodes.iter().filter(|node| node.parent_id.is_none()) {
        render_branch(nodes, root, &mut html);
    }

    if html.is_empty() {
        for node in nodes {
            html.push_str(&render_node(node));
        }
    }

    html
}

fn render_branch(nodes: &[ContentNode], node: &ContentNode, html: &mut String) {
    html.push_str(&render_node(node));

    let mut children: Vec<&ContentNode> = nodes.iter().filter(|child| child.parent_id == Some(node.id)).collect();
    children.sort_by_key(|child| child.order);

    for child in children {
        render_branch(nodes, child, html);
    }
}

fn escape_html(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

/// How a save treats the revision log.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum SaveMode {
    #[default]
    Autosave,
    Milestone,
}

impl SaveMode {
    pub fn from_value(value: Option<&str>) -> Self {
        match value {
            Some("milestone") => Self::Milestone,
            _ => Self::Autosave,
        }
    }
}

/// The content fields a save may write.
#[derive(Clone, Debug, Default)]
pub struct SavePayload {
    pub title: Option<String>,
    pub content_html: Option<String>,
    pub content_json: Option<serde_json::Value>,
    pub plain_text: Option<String>,
    pub footnotes: Option<serde_json::Value>,
    pub summary: Option<String>,
}

/// The saved node and the milestone revision it produced, if any.
pub struct SaveResult {
    pub node: ContentNode,
    pub revision: Option<NodeRevision>,
}

/// A save that failed because the caller lost (or never held) the lock.
pub enum SaveFailure {
    Lock(LockConflict),
    Error(laravel::Error),
}

impl SaveFailure {
    fn classify<T>(result: laravel::Result<T>) -> Result<T, Self> {
        result.map_err(|error| match error.downcast_ref::<LockConflict>() {
            Some(conflict) => Self::Lock(conflict.clone()),
            None => Self::Error(error),
        })
    }
}

/// Persist one node inside a transaction: check the lock, rewrite the content and stats, and
/// record a milestone revision when asked.
pub async fn save_node(
    node: ContentNode,
    payload: SavePayload,
    lock_token: Option<String>,
    save_mode: SaveMode,
    user_id: Option<Uuid>,
    require_lock: bool,
) -> Result<SaveResult, SaveFailure> {
    SaveFailure::classify(
        db::transaction(async |_| {
            let mut locked = ContentNode::query()
                .filter(ContentNode::id.eq(node.id))
                .lock_for_update()
                .first()
                .await?
                .or_abort(404)?;

            if require_lock && lock_token.is_none() {
                return Err(laravel::Error::new(
                    423,
                    LockConflict {
                        message: "lock_token مطلوب لحفظ هذه العقدة.".to_owned(),
                        locked_by: None,
                        expires_at: None,
                    },
                ));
            }

            if let Some(token) = lock_token.as_deref() {
                let Some(user_id) = user_id else {
                    return Err(laravel::Error::new(
                        423,
                        LockConflict {
                            message: "يجب تسجيل الدخول لحجز قفل التحرير.".to_owned(),
                            locked_by: None,
                            expires_at: None,
                        },
                    ));
                };

                match assert_studio_lock(locked.id, user_id, token).await {
                    Ok(()) => {}
                    Err(LockFailure::Conflict(conflict)) => return Err(laravel::Error::new(423, conflict)),
                    Err(LockFailure::Error(error)) => return Err(error),
                }
            }

            if let Some(title) = payload.title.as_deref()
                && title != locked.title
            {
                update!(locked { title }).await?;
            }

            let plain_text = resolve_plain_text(&payload, &locked);
            let word_count = plain_text.split_whitespace().count() as i32;
            let char_count = plain_text.chars().count() as i32;
            let reading_time_minutes = if word_count == 0 {
                Decimal::from(0)
            } else {
                Decimal::from(i64::from((word_count + 199) / 200))
            };
            let content_hash = sha256(&plain_text).await?;

            let mut metadata = locked.metadata.clone();
            if let Some(footnotes) = payload.footnotes.clone() {
                if !metadata.is_object() {
                    metadata = serde_json::json!({});
                }
                metadata["footnotes"] = footnotes;
            }

            let mut write = locked
                .update()
                .plain_text(&plain_text)
                .word_count(word_count)
                .char_count(char_count)
                .reading_time_minutes(reading_time_minutes)
                .content_hash(&content_hash)
                .metadata(&metadata)
                .is_manually_edited(true)
                .last_editor_id(user_id);

            if let Some(html) = payload.content_html.as_deref() {
                write = write.content_html(html);
            }
            if let Some(json) = payload.content_json.clone() {
                write = write.content_json(json);
            }

            write.await?;
            locked.refresh().await?;

            let revision = if save_mode == SaveMode::Milestone {
                create_milestone(&locked, payload.summary.as_deref(), user_id).await?
            } else {
                None
            };

            Ok(SaveResult { node: locked, revision })
        })
        .await,
    )
}

/// Record a milestone snapshot unless the content hash matches the newest one.
pub async fn create_milestone(
    node: &ContentNode,
    summary: Option<&str>,
    user_id: Option<Uuid>,
) -> laravel::Result<Option<NodeRevision>> {
    let content_hash = node.content_hash.clone().unwrap_or_default();
    let last = NodeRevision::query()
        .filter(NodeRevision::is_content_revision() & NodeRevision::node_id.eq(node.id))
        .order_by(NodeRevision::version_number.desc())
        .first()
        .await?;

    if last.is_some_and(|revision| revision.content_hash == content_hash) {
        return Ok(None);
    }

    let mut revision = create!(NodeRevision {
        node_type: NodeRevision::CONTENT_NODE_TYPE,
        node_id: node.id,
        content_hash: &content_hash,
        title: &node.title,
        content_html: node.content_html.clone(),
        content_json: node.content_json.clone(),
        plain_text: node.plain_text.clone(),
        word_count: node.word_count,
        char_count: node.char_count,
        change_summary: summary.map(str::to_owned),
        created_by: user_id,
    })
    .await?;

    revision.refresh().await?;

    Ok(Some(revision))
}

/// A light revision row for the versions panel.
#[derive(Serialize)]
pub struct VersionSummary {
    pub version_number: i32,
    pub created_at: Timestamp,
    pub change_summary: Option<String>,
    pub title: String,
    pub word_count: i32,
    pub char_count: i32,
    pub content_hash: String,
}

pub async fn version_summaries(node_id: Uuid) -> laravel::Result<Vec<VersionSummary>> {
    let revisions = NodeRevision::query()
        .filter(NodeRevision::is_content_revision() & NodeRevision::node_id.eq(node_id))
        .order_by(NodeRevision::version_number.desc())
        .limit(50)
        .get()
        .await?;

    Ok(revisions
        .into_iter()
        .map(|revision| VersionSummary {
            version_number: revision.version_number,
            created_at: revision.created_at,
            change_summary: revision.change_summary,
            title: revision.title,
            word_count: revision.word_count,
            char_count: revision.char_count,
            content_hash: revision.content_hash,
        })
        .collect())
}

pub async fn count_versions(node_id: Uuid) -> laravel::Result<i64> {
    let count = NodeRevision::query()
        .filter(NodeRevision::is_content_revision() & NodeRevision::node_id.eq(node_id))
        .count()
        .await?;

    Ok(count as i64)
}

pub async fn find_version(node_id: Uuid, version_number: i32) -> laravel::Result<Option<NodeRevision>> {
    NodeRevision::query()
        .filter(
            NodeRevision::is_content_revision()
                & NodeRevision::node_id.eq(node_id)
                & NodeRevision::version_number.eq(version_number),
        )
        .first()
        .await
}

/// The newest revision of a node, used when a restore names no version.
pub async fn latest_version(node_id: Uuid) -> laravel::Result<Option<NodeRevision>> {
    NodeRevision::query()
        .filter(NodeRevision::is_content_revision() & NodeRevision::node_id.eq(node_id))
        .order_by(NodeRevision::version_number.desc())
        .first()
        .await
}

/// The save payload that restores a revision's snapshot.
pub fn restore_payload(revision: &NodeRevision) -> SavePayload {
    SavePayload {
        content_html: revision.content_html.clone(),
        content_json: revision.content_json.clone(),
        plain_text: revision.plain_text.clone(),
        summary: Some(format!("استرجاع الإصدار {}", revision.version_number)),
        ..SavePayload::default()
    }
}

fn resolve_plain_text(payload: &SavePayload, node: &ContentNode) -> String {
    if let Some(text) = &payload.plain_text {
        return text.clone();
    }
    if let Some(json) = &payload.content_json {
        return text_from_json(json);
    }
    if let Some(html) = &payload.content_html {
        return strip_tags(html);
    }

    node.plain_text.clone().unwrap_or_default()
}

/// Pull the text out of a Tiptap-style document tree.
fn text_from_json(value: &serde_json::Value) -> String {
    let mut parts = Vec::new();
    collect_text(value, &mut parts);

    parts.join(" ").split_whitespace().collect::<Vec<_>>().join(" ")
}

fn collect_text(value: &serde_json::Value, parts: &mut Vec<String>) {
    match value {
        serde_json::Value::String(text) => {
            let text = text.trim();
            if !text.is_empty() {
                parts.push(text.to_owned());
            }
        }
        serde_json::Value::Object(map) => {
            if let Some(text) = map.get("text") {
                collect_text(text, parts);
            } else if let Some(content) = map.get("content") {
                collect_text(content, parts);
            }
        }
        serde_json::Value::Array(items) => {
            for item in items {
                collect_text(item, parts);
            }
        }
        _ => {}
    }
}

/// Drop tags from HTML and collapse whitespace, enough to count words.
fn strip_tags(html: &str) -> String {
    let mut text = String::new();
    let mut in_tag = false;

    for character in html.chars() {
        match character {
            '<' => in_tag = true,
            '>' if in_tag => in_tag = false,
            _ if !in_tag => text.push(character),
            _ => {}
        }
    }

    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The SHA-256 of `text` as 64 hex characters, computed by PostgreSQL.
async fn sha256(text: &str) -> laravel::Result<String> {
    let hash = db::query!("SELECT encode(sha256(convert_to({text}, 'UTF8')), 'hex')")
        .scalar::<String>()
        .await?;

    Ok(hash.unwrap_or_default())
}

/// The content kinds an entity may add, in menu order.
pub fn allowed_node_types(entity_type: StudioEntityType) -> &'static [ContentNodeKind] {
    entity_type.allowed_node_types()
}
