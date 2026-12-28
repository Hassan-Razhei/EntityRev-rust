use laravel::auth::Authenticated;
use laravel::prelude::*;
use laravel::str::Uuid;
use serde_json::json;

use crate::actions::studio::editor::resolve_entity_by_id_for;
use crate::actions::studio::locks::{LockFailure, ensure_document_writable_by, ensure_node_writable_by};
use crate::actions::studio::segments;
use crate::http::handlers::studio::responses::lock_conflict;
use crate::models::{StudioEntityType, User};

#[laravel::input]
#[validate(authenticated)]
pub struct NewSegment {
    pub entity_id: Uuid,
    pub entity_type: StudioEntityType,
    #[validate(required, max_length(255))]
    pub title: String,
    #[validate(min_value(0.0))]
    pub start_time: Option<f64>,
    #[validate(min_value(0.0))]
    pub end_time: Option<f64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateSegment {
    pub entity_id: Uuid,
    pub entity_type: StudioEntityType,
    #[validate(max_length(255))]
    pub title: Option<String>,
    #[validate(min_value(0.0))]
    pub start_time: Option<f64>,
    #[validate(min_value(0.0))]
    pub end_time: Option<f64>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct DeleteSegment {
    pub entity_id: Uuid,
    pub entity_type: StudioEntityType,
}

/// Create a transcription segment for a media entity.
pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<NewSegment>,
) -> laravel::Result<Response> {
    if resolve_entity_by_id_for(input.entity_type, input.entity_id, &user)
        .await?
        .is_none()
    {
        laravel::abort!(404, "الكيان المطلوب غير موجود.");
    }
    if let Err(failure) = ensure_document_writable_by(input.entity_type, input.entity_id, Some(user.id)).await {
        return lock_failure_response(failure);
    }
    let segment = segments::create_segment(
        input.entity_type,
        input.entity_id,
        &input.title,
        input.start_time,
        input.end_time,
    )
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "message": "تم إنشاء المقطع بنجاح",
            "segment": segment,
        })),
    )
        .into_response())
}

/// Rename a segment or move its start.
pub async fn update(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<String>,
    Valid(input): Valid<UpdateSegment>,
) -> laravel::Result<Response> {
    if resolve_entity_by_id_for(input.entity_type, input.entity_id, &user)
        .await?
        .is_none()
    {
        laravel::abort!(404, "الكيان المطلوب غير موجود.");
    }
    let id = segment_id(&id)?;
    if let Err(failure) = ensure_document_writable_by(input.entity_type, input.entity_id, Some(user.id)).await {
        return lock_failure_response(failure);
    }
    if let Err(failure) = ensure_node_writable_by(id, Some(user.id)).await {
        return lock_failure_response(failure);
    }
    let segment = segments::update_segment(
        id,
        input.entity_type,
        input.entity_id,
        input.title.as_deref(),
        input.start_time,
        input.end_time,
    )
    .await?;

    Ok(Json(json!({
        "message": "تم تحديث المقطع بنجاح",
        "segment": segment,
    }))
    .into_response())
}

/// Soft-delete a segment.
pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<String>,
    Valid(input): Valid<DeleteSegment>,
) -> laravel::Result<Response> {
    if resolve_entity_by_id_for(input.entity_type, input.entity_id, &user)
        .await?
        .is_none()
    {
        laravel::abort!(404, "الكيان المطلوب غير موجود.");
    }
    let id = segment_id(&id)?;
    if let Err(failure) = ensure_document_writable_by(input.entity_type, input.entity_id, Some(user.id)).await {
        return lock_failure_response(failure);
    }
    if let Err(failure) = ensure_node_writable_by(id, Some(user.id)).await {
        return lock_failure_response(failure);
    }
    segments::destroy_segment(id, input.entity_type, input.entity_id).await?;

    Ok(Json(json!({
        "message": "تم حذف المقطع بنجاح",
    }))
    .into_response())
}

fn lock_failure_response(failure: LockFailure) -> laravel::Result<Response> {
    match failure {
        LockFailure::Conflict(conflict) => Ok(lock_conflict(conflict)),
        LockFailure::Error(error) => Err(error),
    }
}

fn segment_id(id: &str) -> laravel::Result<Uuid> {
    match id.parse::<Uuid>() {
        Ok(id) => Ok(id),
        Err(_) => laravel::abort!(404, "المقطع المطلوب غير موجود."),
    }
}
