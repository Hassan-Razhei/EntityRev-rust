use laravel::db;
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
    db::transaction(async |_| {
        let entity = media_entity(entity_type, entity_id).await?;

        let start_ms = milliseconds(start_time.unwrap_or(0.0));
        let end_ms = end_time.map(milliseconds).unwrap_or(start_ms + 10_000);
        ensure_within_duration(&entity, start_ms)?;
        ensure_within_duration(&entity, end_ms)?;
        ensure_ordered(start_ms, end_ms)?;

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

        Ok::<_, laravel::Error>(node)
    })
    .await
}

/// Rename a segment or move its start time, keeping the tree in recording order.
pub async fn update_segment(
    id: Uuid,
    entity_type: StudioEntityType,
    entity_id: Uuid,
    title: Option<&str>,
    start_time: Option<f64>,
    end_time: Option<f64>,
) -> laravel::Result<ContentNode> {
    db::transaction(async |_| {
        let entity = media_entity(entity_type, entity_id).await?;
        let mut node = segment_node(id, entity_type, entity.id()).await?;

        let start_ms = start_time.map(milliseconds).or(node.start_ms);
        let end_ms = end_time.map(milliseconds).or(node.end_ms);

        if let (Some(start_ms), Some(end_ms)) = (start_ms, end_ms) {
            ensure_ordered(start_ms, end_ms)?;
        }
        if let Some(start_ms) = start_time.map(milliseconds) {
            ensure_within_duration(&entity, start_ms)?;
        }
        if let Some(end_ms) = end_time.map(milliseconds) {
            ensure_within_duration(&entity, end_ms)?;
        }

        if let Some(title) = title
            && title != node.title
        {
            update!(node { title }).await?;
        }

        if let Some(start_ms) = start_time.map(milliseconds)
            && node.start_ms.is_none_or(|old| (old - start_ms).abs() > 100)
        {
            update!(node { start_ms }).await?;
        }

        if let Some(end_ms) = end_time.map(milliseconds)
            && node.end_ms != Some(end_ms)
        {
            update!(node { end_ms }).await?;
        }

        resequence(entity.id()).await?;

        node.refresh().await?;

        Ok::<_, laravel::Error>(node)
    })
    .await
}

/// Soft-delete a segment and close the gap in its order.
pub async fn destroy_segment(id: Uuid, entity_type: StudioEntityType, entity_id: Uuid) -> laravel::Result<()> {
    db::transaction(async |_| {
        let entity = media_entity(entity_type, entity_id).await?;
        let mut node = segment_node(id, entity_type, entity.id()).await?;

        update!(node {
            deleted_at: laravel::now()
        })
        .await?;

        resequence(entity.id()).await
    })
    .await
}

/// Resolve a media entity, refusing book and manuscript types.
async fn media_entity(entity_type: StudioEntityType, entity_id: Uuid) -> laravel::Result<StudioEntity> {
    if !entity_type.is_media() {
        laravel::abort!(422, "المقاطع متاحة للصوتيات والمرئيات فقط.");
    }

    resolve_entity_by_id(entity_type, entity_id).await?.or_abort(404)
}

async fn segment_node(id: Uuid, entity_type: StudioEntityType, entity_id: Uuid) -> laravel::Result<ContentNode> {
    ContentNode::query()
        .filter(
            ContentNode::is_visible()
                & ContentNode::id.eq(id)
                & ContentNode::entity_type.eq(entity_type)
                & ContentNode::entity_id.eq(entity_id),
        )
        .first()
        .await?
        .or_abort(404)
}

fn milliseconds(seconds: f64) -> i64 {
    (seconds.max(0.0) * 1000.0).round() as i64
}

fn ensure_within_duration(entity: &StudioEntity, time_ms: i64) -> laravel::Result<()> {
    if let Some(duration) = entity.duration_ms()
        && time_ms > duration
    {
        laravel::abort!(
            422,
            "تعذر الإضافة: الوقت المدخل يتجاوز مدة ملف الميديا ({} ثانية).",
            duration / 1000
        );
    }

    Ok(())
}

fn ensure_ordered(start_ms: i64, end_ms: i64) -> laravel::Result<()> {
    if end_ms < start_ms {
        laravel::abort!(422, "وقت نهاية المقطع يجب ألا يسبق وقت بدايته.");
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
