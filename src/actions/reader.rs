use laravel::model::row;
use laravel::numeric::Decimal;
use laravel::str::Uuid;
use serde::Serialize;

use crate::actions::studio::editor::{StudioEntity, sanitize_html};
use crate::models::{ContentNode, ContentNodeKind, ReadingPosition, User};

/// One entry of the reader's table of contents.
#[derive(Serialize)]
pub struct ReaderNode {
    pub id: Uuid,
    pub parent_id: Option<Uuid>,
    pub title: String,
    pub slug: String,
    pub node_type: ContentNodeKind,
    pub order: i32,
    pub depth: i32,
    pub is_leaf: bool,
    pub start_ms: Option<i64>,
    pub end_ms: Option<i64>,
}

impl From<&ContentNode> for ReaderNode {
    fn from(node: &ContentNode) -> Self {
        Self {
            id: node.id,
            parent_id: node.parent_id,
            title: node.title.clone(),
            slug: node.slug.clone(),
            node_type: node.node_type,
            order: node.order,
            depth: node.depth,
            is_leaf: node.is_leaf,
            start_ms: node.start_ms,
            end_ms: node.end_ms,
        }
    }
}

/// One manuscript page rendered inline in the vertical reader.
#[derive(Serialize)]
pub struct ReaderSibling {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub content: Option<serde_json::Value>,
    pub html_content: String,
    pub metadata: serde_json::Value,
}

/// The table of contents, in reading order (depth-first through each parent's children).
pub fn hierarchy(nodes: &[ContentNode]) -> Vec<ReaderNode> {
    if nodes.is_empty() {
        return Vec::new();
    }

    let ids: std::collections::HashSet<Uuid> = nodes.iter().map(|node| node.id).collect();
    let mut children: std::collections::HashMap<Option<Uuid>, Vec<&ContentNode>> = std::collections::HashMap::new();

    for node in nodes {
        let parent = node.parent_id.filter(|id| ids.contains(id));
        children.entry(parent).or_default().push(node);
    }

    let mut ordered = Vec::with_capacity(nodes.len());
    let mut visited = std::collections::HashSet::new();

    fn visit<'a>(
        node: &'a ContentNode,
        children: &std::collections::HashMap<Option<Uuid>, Vec<&'a ContentNode>>,
        visited: &mut std::collections::HashSet<Uuid>,
        ordered: &mut Vec<&'a ContentNode>,
    ) {
        if !visited.insert(node.id) {
            return;
        }

        ordered.push(node);

        for child in children.get(&Some(node.id)).into_iter().flatten() {
            visit(child, children, visited, ordered);
        }
    }

    for root in children.get(&None).into_iter().flatten() {
        visit(root, &children, &mut visited, &mut ordered);
    }

    // Nodes whose parent is missing or cyclic still appear once, in their original order.
    for node in nodes {
        if visited.insert(node.id) {
            ordered.push(node);
        }
    }

    ordered.into_iter().map(ReaderNode::from).collect()
}

/// Every page of a manuscript, for the continuous vertical view.
pub fn manuscript_pages(nodes: &[ContentNode]) -> Vec<ReaderSibling> {
    nodes
        .iter()
        .map(|node| ReaderSibling {
            id: node.id,
            slug: node.slug.clone(),
            title: node.title.clone(),
            content: node.content_json.clone(),
            html_content: sanitize_html(node.content()),
            metadata: node.metadata.clone(),
        })
        .collect()
}

/// Whether `user` may read the entity's content.
///
/// Restricted entities need a verified researcher or a studio role, mirroring the
/// reference app's view policy; everyone else gets a not-found answer.
pub fn can_read(entity: &StudioEntity, user: Option<&User>) -> bool {
    !entity.is_restricted() || user.is_some_and(|user| user.is_active && user.role.can_view_restricted())
}

/// The saved position of one user inside an entity, if any.
pub async fn position_for(
    user_id: Uuid,
    entity_type: &str,
    entity_id: Uuid,
) -> laravel::Result<Option<ReadingPosition>> {
    ReadingPosition::query()
        .filter(
            ReadingPosition::is_visible()
                & ReadingPosition::user_id.eq(user_id)
                & ReadingPosition::entity_type.eq(entity_type)
                & ReadingPosition::entity_id.eq(entity_id),
        )
        .first()
        .await
}

/// Move the saved position of one user inside an entity, creating it on first read.
pub async fn save_position(
    user_id: Uuid,
    entity_type: &str,
    entity_id: Uuid,
    node_slug: &str,
    scroll_offset: i32,
    timestamp: Option<Decimal>,
) -> laravel::Result<ReadingPosition> {
    ReadingPosition::upsert(
        row!([ReadingPosition {
            user_id,
            entity_type: entity_type.to_owned(),
            entity_id,
            node_slug: Some(node_slug.to_owned()),
            scroll_offset,
            timestamp,
            last_read_at: laravel::now(),
            deleted_at: None,
        }]),
        (
            ReadingPosition::user_id,
            ReadingPosition::entity_type,
            ReadingPosition::entity_id,
        ),
        (
            ReadingPosition::node_slug,
            ReadingPosition::scroll_offset,
            ReadingPosition::timestamp,
            ReadingPosition::last_read_at,
            ReadingPosition::deleted_at,
        ),
    )
    .await?;

    position_for(user_id, entity_type, entity_id)
        .await?
        .ok_or_else(|| laravel::Error::msg("reading position was not saved"))
}
