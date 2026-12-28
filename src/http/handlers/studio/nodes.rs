use laravel::auth::Authenticated;
use laravel::model::create;
use laravel::prelude::*;
use laravel::str::Uuid;
use serde_json::json;

use crate::actions::studio::editor::{nodes_for, resolve_entity_or_fail_for};
use crate::actions::studio::locks::{LockFailure, ensure_document_writable_by};
use crate::http::handlers::studio::editor::parse_entity_type;
use crate::http::handlers::studio::responses::lock_conflict;
use crate::models::{ContentNode, ContentNodeKind, User};

#[laravel::input]
#[validate(authenticated)]
pub struct NewContentNode {
    #[serde(rename = "type")]
    pub node_type: ContentNodeKind,
    #[validate(required, max_length(500))]
    pub title: String,
    pub time: Option<f64>,
    pub parent_id: Option<Uuid>,
}

/// Add a node to an entity's content tree.
pub async fn store(
    Authenticated(user): Authenticated<User>,
    Params((entity_type, slug)): Params<(String, String)>,
    Valid(input): Valid<NewContentNode>,
) -> laravel::Result<Response> {
    let entity_type = parse_entity_type(&entity_type)?;

    if !entity_type.allowed_node_types().contains(&input.node_type) {
        laravel::abort!(
            422,
            "نوع العقدة غير مسموح لهذا الكيان. المسموح: {}.",
            entity_type
                .allowed_node_types()
                .iter()
                .map(|kind| kind.label())
                .collect::<Vec<_>>()
                .join("، ")
        );
    }

    let entity = resolve_entity_or_fail_for(entity_type, &slug, &user).await?;
    if let Err(failure) = ensure_document_writable_by(entity_type, entity.id(), Some(user.id)).await {
        return match failure {
            LockFailure::Conflict(conflict) => Ok(lock_conflict(conflict)),
            LockFailure::Error(error) => Err(error),
        };
    }
    let nodes = nodes_for(&entity).await?;

    if let Some(parent_id) = input.parent_id
        && !nodes.iter().any(|node| node.id == parent_id)
    {
        laravel::abort!(422, "العقدة الأب لا تتبع هذا الكيان.");
    }

    let start_ms = input.time.map(|time| (time.max(0.0) * 1000.0).round() as i64);
    let end_ms = start_ms.map(|start| start + 10_000);
    if let Some(duration) = entity.duration_ms()
        && let Some(end_ms) = end_ms
        && end_ms > duration
    {
        laravel::abort!(
            422,
            "تعذر الإضافة: الوقت المدخل يتجاوز مدة ملف الميديا ({} ثانية).",
            duration / 1000
        );
    }

    let order = nodes.iter().map(|node| node.order).max().unwrap_or(0) + 1;
    let slug = ContentNode::unique_slug(entity.id(), &input.title).await?;

    let node = create!(ContentNode {
        entity_type: entity.entity_type(),
        entity_id: entity.id(),
        parent_id: input.parent_id,
        node_type: input.node_type,
        title: &input.title,
        slug,
        order,
        start_ms,
        end_ms,
        content_html: "<p></p>",
        plain_text: "",
    })
    .await?;

    Ok(Json(json!({
        "message": "تمت إضافة العنصر بنجاح",
        "node": node,
        "redirect": format!("/studio/{}/{}/{}", entity_type.value(), entity.slug(), node.id),
    }))
    .into_response())
}
