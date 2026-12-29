use laravel::db;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use laravel::prelude::OrAbort;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::actions::studio::locks::{
    LockConflict, LockFailure, assert_studio_lock, ensure_document_writable_by, ensure_node_writable_by,
};
use crate::models::{
    Audio, Book, ContentNode, ContentNodeKind, Manuscript, NodeRevision, StudioEntityType, User, Video,
};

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

    pub fn subtitle(&self) -> Option<&str> {
        match self {
            Self::Book(book) => book.subtitle.as_deref(),
            Self::Manuscript(_) => None,
            Self::Audio(audio) => audio.subtitle.as_deref(),
            Self::Video(video) => video.subtitle.as_deref(),
        }
    }

    pub fn original_title(&self) -> Option<&str> {
        match self {
            Self::Book(book) => book.original_title.as_deref(),
            Self::Manuscript(manuscript) => manuscript.original_title.as_deref(),
            Self::Audio(_) | Self::Video(_) => None,
        }
    }

    pub fn copy_symbol(&self) -> Option<&str> {
        match self {
            Self::Book(_) => None,
            Self::Manuscript(manuscript) => manuscript.copy_symbol.as_deref(),
            Self::Audio(audio) => audio.copy_symbol.as_deref(),
            Self::Video(video) => video.copy_symbol.as_deref(),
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
    pub subtitle: Option<String>,
    pub original_title: Option<String>,
    pub copy_symbol: Option<String>,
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
            subtitle: entity.subtitle().map(str::to_owned),
            original_title: entity.original_title().map(str::to_owned),
            copy_symbol: entity.copy_symbol().map(str::to_owned),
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

pub fn ensure_entity_readable(entity: &StudioEntity, user: &User) -> laravel::Result<()> {
    if entity.is_restricted() && !user.can_view_restricted() {
        laravel::abort!(403, "هذا الكيان مقيّد الوصول.");
    }

    Ok(())
}

pub async fn resolve_entity_or_fail_for(
    entity_type: StudioEntityType,
    slug: &str,
    user: &User,
) -> laravel::Result<StudioEntity> {
    let entity = resolve_entity_or_fail(entity_type, slug).await?;
    ensure_entity_readable(&entity, user)?;

    Ok(entity)
}

pub async fn resolve_entity_by_id_for(
    entity_type: StudioEntityType,
    id: Uuid,
    user: &User,
) -> laravel::Result<Option<StudioEntity>> {
    let Some(entity) = resolve_entity_by_id(entity_type, id).await? else {
        return Ok(None);
    };
    ensure_entity_readable(&entity, user)?;

    Ok(Some(entity))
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
    html.push_str(&sanitize_html(node.content()));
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
    mut payload: SavePayload,
    lock_token: Option<String>,
    save_mode: SaveMode,
    user_id: Option<Uuid>,
    require_lock: bool,
) -> Result<SaveResult, SaveFailure> {
    if let Some(html) = payload.content_html.as_deref() {
        payload.content_html = Some(sanitize_html(html));
    }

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

            match ensure_document_writable_by(locked.entity_type, locked.entity_id, user_id).await {
                Ok(()) => {}
                Err(LockFailure::Conflict(conflict)) => return Err(laravel::Error::new(423, conflict)),
                Err(LockFailure::Error(error)) => return Err(error),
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
            } else {
                match ensure_node_writable_by(locked.id, user_id).await {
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

    if last.is_some_and(|revision| revision.content_hash == content_hash && revision.title == node.title) {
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
        patch_diff: node
            .metadata
            .get("footnotes")
            .filter(|value| !value.is_null())
            .cloned()
            .map(|footnotes| serde_json::json!({ "footnotes": footnotes })),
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
        title: Some(revision.title.clone()),
        content_html: revision.content_html.clone(),
        content_json: revision.content_json.clone(),
        plain_text: revision.plain_text.clone(),
        footnotes: revision
            .patch_diff
            .as_ref()
            .and_then(|value| value.get("footnotes"))
            .cloned(),
        summary: Some(format!("استرجاع الإصدار {}", revision.version_number)),
    }
}

const ALLOWED_HTML_TAGS: &[&str] = &[
    "a",
    "b",
    "blockquote",
    "br",
    "code",
    "div",
    "em",
    "figcaption",
    "figure",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "i",
    "img",
    "li",
    "mark",
    "ol",
    "p",
    "pre",
    "s",
    "span",
    "strong",
    "sub",
    "sup",
    "table",
    "tbody",
    "td",
    "th",
    "thead",
    "tr",
    "u",
    "ul",
];
const VOID_HTML_TAGS: &[&str] = &["br", "hr", "img"];
const DROP_CONTENT_HTML_TAGS: &[&str] = &[
    "script", "style", "iframe", "object", "embed", "svg", "math", "template", "noscript", "textarea", "title",
];

/// Strip unsafe markup while keeping the editor's formatting and structure markers.
pub fn sanitize_html(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut output = String::with_capacity(input.len());
    let mut index = 0;

    while index < bytes.len() {
        if bytes[index] != b'<' {
            let start = index;
            while index < bytes.len() && bytes[index] != b'<' {
                index += 1;
            }
            output.push_str(&input[start..index]);
            continue;
        }

        if input[index..].starts_with("<!--") {
            index = input[index + 4..]
                .find("-->")
                .map_or(bytes.len(), |offset| index + 4 + offset + 3);
            continue;
        }

        if matches!(bytes.get(index + 1), Some(b'!') | Some(b'?')) {
            index = input[index + 1..]
                .find('>')
                .map_or(bytes.len(), |offset| index + 1 + offset + 1);
            continue;
        }

        let Some(parsed) = parse_html_tag(input, index) else {
            output.push_str("&lt;");
            index += 1;
            continue;
        };
        let ParsedHtmlTag {
            closing,
            name,
            attributes,
            self_closing,
            next,
        } = parsed;

        index = next;

        if DROP_CONTENT_HTML_TAGS.contains(&name.as_str()) {
            if !closing && !self_closing {
                index = skip_html_element(input, index, &name);
            }
            continue;
        }

        if !ALLOWED_HTML_TAGS.contains(&name.as_str()) {
            continue;
        }

        if closing {
            if !VOID_HTML_TAGS.contains(&name.as_str()) {
                output.push_str("</");
                output.push_str(&name);
                output.push('>');
            }
            continue;
        }

        let mut tag = String::new();
        tag.push('<');
        tag.push_str(&name);
        for (key, raw_value) in attributes {
            let Some(value) = safe_html_attribute(&name, &key, &raw_value) else {
                continue;
            };
            tag.push(' ');
            tag.push_str(&key);
            tag.push_str("=\"");
            push_escaped_attribute(&mut tag, &value);
            tag.push('"');
        }
        tag.push('>');
        output.push_str(&tag);
    }

    output
}

struct ParsedHtmlTag {
    closing: bool,
    name: String,
    attributes: Vec<(String, String)>,
    self_closing: bool,
    next: usize,
}

fn parse_html_tag(input: &str, start: usize) -> Option<ParsedHtmlTag> {
    let bytes = input.as_bytes();
    let mut index = start + 1;
    let closing = bytes.get(index) == Some(&b'/');
    if closing {
        index += 1;
    }

    let name_start = index;
    while index < bytes.len() && (bytes[index].is_ascii_alphanumeric() || bytes[index] == b'-') {
        index += 1;
    }
    if index == name_start {
        return None;
    }
    let name = input[name_start..index].to_ascii_lowercase();

    let mut attributes = Vec::new();
    let mut self_closing = false;

    loop {
        while index < bytes.len() && bytes[index].is_ascii_whitespace() {
            index += 1;
        }
        if index >= bytes.len() {
            return None;
        }
        if bytes[index] == b'>' {
            return Some(ParsedHtmlTag {
                closing,
                name,
                attributes,
                self_closing,
                next: index + 1,
            });
        }
        if bytes[index] == b'/' && bytes.get(index + 1) == Some(&b'>') {
            self_closing = true;
            return Some(ParsedHtmlTag {
                closing,
                name,
                attributes,
                self_closing,
                next: index + 2,
            });
        }

        let attr_start = index;
        while index < bytes.len() && !bytes[index].is_ascii_whitespace() && !matches!(bytes[index], b'=' | b'>' | b'/')
        {
            index += 1;
        }
        if index == attr_start {
            index += 1;
            continue;
        }
        let key = input[attr_start..index].to_ascii_lowercase();
        while index < bytes.len() && bytes[index].is_ascii_whitespace() {
            index += 1;
        }

        let mut value = String::new();
        if bytes.get(index) == Some(&b'=') {
            index += 1;
            while index < bytes.len() && bytes[index].is_ascii_whitespace() {
                index += 1;
            }
            if let Some(quote @ (b'"' | b'\'')) = bytes.get(index).copied() {
                index += 1;
                let value_start = index;
                while index < bytes.len() && bytes[index] != quote {
                    index += 1;
                }
                if index >= bytes.len() {
                    return None;
                }
                value = input[value_start..index].to_owned();
                index += 1;
            } else {
                let value_start = index;
                while index < bytes.len() && !bytes[index].is_ascii_whitespace() && bytes[index] != b'>' {
                    index += 1;
                }
                value = input[value_start..index].to_owned();
            }
        }

        if !closing {
            attributes.push((key, value));
        }
    }
}

fn skip_html_element(input: &str, start: usize, tag: &str) -> usize {
    let lower = input.to_ascii_lowercase();
    let closing = format!("</{tag}");
    let mut index = start;
    while let Some(offset) = lower[index..].find(&closing) {
        let candidate = index + offset;
        let after_name = lower.as_bytes().get(candidate + closing.len()).copied();
        if matches!(
            after_name,
            Some(b'>') | Some(b' ') | Some(b'\t') | Some(b'\r') | Some(b'\n')
        ) {
            return input[candidate..]
                .find('>')
                .map_or(input.len(), |end| candidate + end + 1);
        }
        index = candidate + closing.len();
    }
    input.len()
}

fn safe_html_attribute(tag: &str, key: &str, raw_value: &str) -> Option<String> {
    if key.starts_with("on") {
        return None;
    }

    let value = decode_basic_html_entities(raw_value);
    match key {
        "href" if tag == "a" => safe_url(&value, true).then_some(value),
        "src" if tag == "img" => safe_url(&value, false).then_some(value),
        "alt" | "width" | "height" if tag == "img" => Some(value),
        "colspan" | "rowspan" if matches!(tag, "td" | "th") => value
            .chars()
            .all(|character| character.is_ascii_digit())
            .then_some(value),
        "class" | "title" | "dir" | "lang" => Some(value),
        "data-segment-link" | "data-id" | "data-content-hash" | "data-type" | "data-start-time"
            if tag.starts_with('h') =>
        {
            Some(value)
        }
        key if key.starts_with("data-") && key.len() > 5 => {
            if key[5..]
                .chars()
                .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_'))
            {
                Some(value)
            } else {
                None
            }
        }
        "style" => safe_style(&value).then_some(value),
        _ => None,
    }
}

fn safe_url(value: &str, allow_mailto: bool) -> bool {
    let compact: String = value
        .chars()
        .filter(|character| !character.is_control() && !character.is_whitespace())
        .collect();
    let lower = compact.to_ascii_lowercase();

    if lower.starts_with("javascript:")
        || lower.starts_with("vbscript:")
        || lower.starts_with("data:")
        || lower.contains("javascript:")
    {
        return false;
    }

    if compact.starts_with('/') || compact.starts_with('#') {
        return true;
    }

    if let Some(colon) = compact.find(':') {
        let scheme = &compact[..colon];
        if scheme
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '+' | '-' | '.'))
        {
            return lower.starts_with("http://")
                || lower.starts_with("https://")
                || (allow_mailto && lower.starts_with("mailto:"));
        }
    } else {
        return true;
    }

    false
}

fn safe_style(value: &str) -> bool {
    let declarations: Vec<&str> = value
        .split(';')
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .collect();
    if declarations.is_empty() {
        return false;
    }
    declarations.iter().all(|declaration| {
        let Some((property, raw)) = declaration.split_once(':') else {
            return false;
        };
        if !property.trim().eq_ignore_ascii_case("text-align") {
            return false;
        }
        matches!(
            raw.trim().to_ascii_lowercase().as_str(),
            "left" | "right" | "center" | "justify" | "start" | "end"
        )
    })
}

fn decode_basic_html_entities(value: &str) -> String {
    let mut output = String::with_capacity(value.len());
    let mut rest = value;
    while let Some(entity_start) = rest.find('&') {
        output.push_str(&rest[..entity_start]);
        let after = &rest[entity_start..];
        let Some(end) = after.find(';') else {
            output.push('&');
            rest = &after[1..];
            continue;
        };
        let entity = &after[1..end];
        let decoded = match entity.to_ascii_lowercase().as_str() {
            "colon" => Some(':'),
            "tab" => Some('\t'),
            "newline" => Some('\n'),
            _ => entity.strip_prefix('#').and_then(|number| {
                if let Some(hex) = number.strip_prefix('x').or_else(|| number.strip_prefix('X')) {
                    u32::from_str_radix(hex, 16).ok().and_then(char::from_u32)
                } else {
                    number.parse::<u32>().ok().and_then(char::from_u32)
                }
            }),
        };
        if let Some(character) = decoded {
            output.push(character);
            rest = &after[end + 1..];
        } else {
            output.push('&');
            rest = &after[1..];
        }
    }
    output.push_str(rest);
    output
}

fn push_escaped_attribute(output: &mut String, value: &str) {
    for character in value.chars() {
        match character {
            '&' => output.push_str("&amp;"),
            '"' => output.push_str("&quot;"),
            '<' => output.push_str("&lt;"),
            '>' => output.push_str("&gt;"),
            _ => output.push(character),
        }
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
