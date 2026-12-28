use laravel::auth::Authenticated;
use laravel::prelude::*;
use laravel::str::Uuid;
use serde_json::{Value, json};

use crate::actions::studio::editor::{
    SaveFailure, SaveMode, SavePayload, find_version, latest_version, resolve_entity_by_id_for, restore_payload,
    save_node,
};
use crate::http::handlers::studio::responses::lock_conflict;
use crate::models::{ContentNode, User};

#[laravel::input]
#[validate(authenticated)]
pub struct SaveBookChild {
    pub content_blocks: Option<Value>,
    pub content_html: Option<String>,
    pub plain_text: Option<String>,
    #[validate(max_length(255))]
    pub title: Option<String>,
    #[validate(max_length(1000))]
    pub summary: Option<String>,
    #[validate(max_length(1000))]
    pub change_summary: Option<String>,
    #[validate(max_length(100))]
    pub lock_token: Option<String>,
    #[validate(one_of("autosave", "milestone"))]
    pub save_mode: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct RestoreBookChild {
    #[validate(max_length(100))]
    pub lock_token: Option<String>,
    pub version: Option<i32>,
}

/// Save a book content node through the book-children API.
pub async fn save(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<String>,
    Valid(input): Valid<SaveBookChild>,
) -> laravel::Result<Response> {
    let node = resolve_child(&id).await?;
    if resolve_entity_by_id_for(node.entity_type, node.entity_id, &user)
        .await?
        .is_none()
    {
        laravel::abort!(404, "الكيان المطلوب غير موجود.");
    }

    let payload = SavePayload {
        title: input.title.clone(),
        content_html: input.content_html.clone(),
        content_json: input.content_blocks.clone(),
        plain_text: input.plain_text.clone(),
        summary: input.summary.clone().or_else(|| input.change_summary.clone()),
        ..SavePayload::default()
    };

    let result = save_node(
        node,
        payload,
        input.lock_token.clone(),
        SaveMode::from_value(input.save_mode.as_deref()),
        Some(user.id),
        true,
    )
    .await;

    match result {
        Ok(result) => Ok(Json(json!({
            "message": "Saved",
            "revision": result.revision,
        }))
        .into_response()),
        Err(SaveFailure::Lock(conflict)) => Ok(lock_conflict(conflict)),
        Err(SaveFailure::Error(error)) => Err(error),
    }
}

/// Restore a book content node to a revision number, or the latest revision.
pub async fn restore(
    Authenticated(user): Authenticated<User>,
    Params((id, version)): Params<(String, Option<i32>)>,
    Valid(input): Valid<RestoreBookChild>,
) -> laravel::Result<Response> {
    let node = resolve_child(&id).await?;
    if resolve_entity_by_id_for(node.entity_type, node.entity_id, &user)
        .await?
        .is_none()
    {
        laravel::abort!(404, "الكيان المطلوب غير موجود.");
    }
    let version = match version.or(input.version) {
        Some(version) => find_version(node.id, version).await?,
        None => latest_version(node.id).await?,
    };

    let Some(revision) = version else {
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
        Ok(_) => Ok(Json(json!({
            "message": "Restored",
            "version_number": revision.version_number,
        }))
        .into_response()),
        Err(SaveFailure::Lock(conflict)) => Ok(lock_conflict(conflict)),
        Err(SaveFailure::Error(error)) => Err(error),
    }
}

async fn resolve_child(id: &str) -> laravel::Result<ContentNode> {
    let Ok(id) = id.parse::<Uuid>() else {
        laravel::abort!(404, "عقدة المحتوى غير موجودة.");
    };

    match ContentNode::query()
        .filter(ContentNode::is_visible() & ContentNode::id.eq(id))
        .first()
        .await?
    {
        Some(node) => Ok(node),
        None => laravel::abort!(404, "عقدة المحتوى غير موجودة."),
    }
}
