use laravel::model::{create, update};
use laravel::prelude::OrAbort;
use laravel::str::Uuid;

use crate::actions::studio::editor::{StudioEntity, nodes_for, resolve_entity_by_id};
use crate::models::{ContentNode, StudioEntityType};

/// Create a transcription segment (audio) or scene (video) for a media entity.
pub async fn create_segment(
    entity_type: StudioEntityType,
    entity_id: Uuid,
    title: &str,
    start_time: Option<f64>,
    end_time: Option<f64>,
) -> laravel::Result<ContentNode> {
    let entity = media_entity(entity_type, entity_id).await?;

    let start_ms = milliseconds(start_time.unwrap_or(0.0));
    let end_ms = end_time.map(milliseconds).unwrap_or(start_ms + 10_000);
    ensure_within_duration(&entity, start_ms)?;

    let nodes = nodes_for(&entity).await?;
    let order = nodes.iter().map(|node| node.order).max().unwrap_or(0) + 1;
    let slug = ContentNode::unique_slug(entity.id(), title).await?;

    let node = create!(ContentNode {
        entity_type: entity.entity_type(),
        entity_id: entity.id(),
        node_type: entity.entity_type().default_node_type(),
        title,
        slug,
        order,
        start_ms,
        end_ms,
        content_html: "<p></p>",
        plain_text: "",
    })
    .await?;

    resequence(entity.id()).await?;

    Ok(node)
}

/// Rename a segment or move its start time, keeping the tree in recording order.
pub async fn update_segment(
    id: Uuid,
    entity_type: StudioEntityType,
    entity_id: Uuid,
    title: Option<&str>,
    start_time: Option<f64>,
) -> laravel::Result<ContentNode> {
    let entity = media_entity(entity_type, entity_id).await?;
    let mut node = segment_node(id, entity.id()).await?;

    if let Some(title) = title
        && title != node.title
    {
        update!(node { title }).await?;
    }

    if let Some(start_time) = start_time {
        let start_ms = milliseconds(start_time);
        ensure_within_duration(&entity, start_ms)?;

        if node.start_ms.is_none_or(|old| (old - start_ms).abs() > 100) {
            update!(node { start_ms }).await?;
        }
    }

    resequence(entity.id()).await?;

    node.refresh().await?;

    Ok(node)
}

/// Soft-delete a segment and close the gap in its order.
pub async fn destroy_segment(id: Uuid, entity_type: StudioEntityType, entity_id: Uuid) -> laravel::Result<()> {
    let entity = media_entity(entity_type, entity_id).await?;
    let mut node = segment_node(id, entity.id()).await?;

    update!(node {
        deleted_at: laravel::now()
    })
    .await?;

    resequence(entity.id()).await
}

/// Resolve a media entity, refusing book and manuscript types.
async fn media_entity(entity_type: StudioEntityType, entity_id: Uuid) -> laravel::Result<StudioEntity> {
    if !entity_type.is_media() {
        laravel::abort!(422, "المقاطع متاحة للصوتيات والمرئيات فقط.");
    }

    resolve_entity_by_id(entity_type, entity_id).await?.or_abort(404)
}

async fn segment_node(id: Uuid, entity_id: Uuid) -> laravel::Result<ContentNode> {
    ContentNode::query()
        .filter(ContentNode::is_visible() & ContentNode::id.eq(id) & ContentNode::entity_id.eq(entity_id))
        .first()
        .await?
        .or_abort(404)
}

fn milliseconds(seconds: f64) -> i64 {
    (seconds.max(0.0) * 1000.0).round() as i64
}

fn ensure_within_duration(entity: &StudioEntity, start_ms: i64) -> laravel::Result<()> {
    if let Some(duration) = entity.duration_ms()
        && start_ms > duration
    {
        laravel::abort!(
            422,
            "تعذر الإضافة: الوقت المدخل يتجاوز مدة ملف الميديا ({} ثانية).",
            duration / 1000
        );
    }

    Ok(())
}

/// Rewrite `order` so segments read 1..n in recording order.
async fn resequence(entity_id: Uuid) -> laravel::Result<()> {
    let mut nodes = ContentNode::query()
        .filter(ContentNode::is_visible() & ContentNode::entity_id.eq(entity_id))
        .order_by(ContentNode::order)
        .get()
        .await?;

    nodes.sort_by_key(|node| (node.start_ms.is_none(), node.start_ms.unwrap_or_default(), node.order));

    for (index, mut node) in nodes.into_iter().enumerate() {
        let order = index as i32 + 1;
        if node.order != order {
            update!(node { order }).await?;
        }
    }

    Ok(())
}
