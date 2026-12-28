use laravel::auth::Authenticated;
use laravel::prelude::*;
use laravel::str::Uuid;

use crate::actions::studio::editor::resolve_entity_by_id_for;
use crate::actions::studio::locks::{self, LockFailure};
use crate::http::handlers::studio::editor::parse_entity_type;
use crate::http::handlers::studio::responses::lock_conflict;
use crate::models::{ContentNode, StudioEntityType, User};

#[laravel::input]
#[validate(authenticated)]
pub struct AcquireStudioLock {
    pub node_id: Uuid,
}

#[laravel::input]
#[validate(authenticated)]
pub struct LockTokenInput {
    #[validate(required, max_length(100))]
    pub lock_token: String,
}

#[laravel::input]
#[validate(authenticated)]
pub struct AcquireDocumentLock {
    pub entity_type: StudioEntityType,
    pub entity_id: Uuid,
}

pub async fn acquire_studio_lock(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<AcquireStudioLock>,
) -> laravel::Result<Response> {
    let Some(node) = ContentNode::query()
        .filter(ContentNode::is_visible() & ContentNode::id.eq(input.node_id))
        .first()
        .await?
    else {
        laravel::abort!(404, "عقدة المحتوى غير موجودة.");
    };
    if resolve_entity_by_id_for(node.entity_type, node.entity_id, &user)
        .await?
        .is_none()
    {
        laravel::abort!(404, "الكيان المطلوب غير موجود.");
    }

    match locks::acquire_studio_lock(input.node_id, user.id).await {
        Ok(payload) => Ok(Json(payload).into_response()),
        Err(LockFailure::Conflict(conflict)) => Ok(lock_conflict(conflict)),
        Err(LockFailure::Error(error)) => Err(error),
    }
}

pub async fn heartbeat_studio_lock(
    Authenticated(user): Authenticated<User>,
    Params(node_id): Params<Uuid>,
    Valid(input): Valid<LockTokenInput>,
) -> laravel::Result<Response> {
    match locks::heartbeat_studio_lock(node_id, user.id, &input.lock_token).await {
        Ok(payload) => Ok(Json(payload).into_response()),
        Err(LockFailure::Conflict(conflict)) => Ok(lock_conflict(conflict)),
        Err(LockFailure::Error(error)) => Err(error),
    }
}

pub async fn release_studio_lock(
    Authenticated(user): Authenticated<User>,
    Params(node_id): Params<Uuid>,
    Valid(input): Valid<LockTokenInput>,
) -> laravel::Result<Response> {
    match locks::release_studio_lock(node_id, user.id, &input.lock_token).await {
        Ok(()) => Ok(StatusCode::NO_CONTENT.into_response()),
        Err(LockFailure::Conflict(conflict)) => Ok(lock_conflict(conflict)),
        Err(LockFailure::Error(error)) => Err(error),
    }
}

pub async fn acquire_document_lock(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<AcquireDocumentLock>,
) -> laravel::Result<Response> {
    if resolve_entity_by_id_for(input.entity_type, input.entity_id, &user)
        .await?
        .is_none()
    {
        laravel::abort!(404, "الكيان المطلوب غير موجود.");
    }

    match locks::acquire_document_lock(input.entity_type, input.entity_id, user.id).await {
        Ok(payload) => Ok(Json(payload).into_response()),
        Err(LockFailure::Conflict(conflict)) => Ok(lock_conflict(conflict)),
        Err(LockFailure::Error(error)) => Err(error),
    }
}

pub async fn heartbeat_document_lock(
    Authenticated(user): Authenticated<User>,
    Params((entity_type, entity_id)): Params<(String, String)>,
    Valid(input): Valid<LockTokenInput>,
) -> laravel::Result<Response> {
    let (entity_type, entity_id) = document_scope(&entity_type, &entity_id)?;

    if resolve_entity_by_id_for(entity_type, entity_id, &user).await?.is_none() {
        laravel::abort!(404, "الكيان المطلوب غير موجود.");
    }

    match locks::heartbeat_document_lock(entity_type, entity_id, user.id, &input.lock_token).await {
        Ok(payload) => Ok(Json(payload).into_response()),
        Err(LockFailure::Conflict(conflict)) => Ok(lock_conflict(conflict)),
        Err(LockFailure::Error(error)) => Err(error),
    }
}

pub async fn release_document_lock(
    Authenticated(user): Authenticated<User>,
    Params((entity_type, entity_id)): Params<(String, String)>,
    Valid(input): Valid<LockTokenInput>,
) -> laravel::Result<Response> {
    let (entity_type, entity_id) = document_scope(&entity_type, &entity_id)?;

    match locks::release_document_lock(entity_type, entity_id, user.id, &input.lock_token).await {
        Ok(()) => Ok(StatusCode::NO_CONTENT.into_response()),
        Err(LockFailure::Conflict(conflict)) => Ok(lock_conflict(conflict)),
        Err(LockFailure::Error(error)) => Err(error),
    }
}

fn document_scope(entity_type: &str, entity_id: &str) -> laravel::Result<(StudioEntityType, Uuid)> {
    let entity_type = parse_entity_type(entity_type)?;
    let Ok(entity_id) = entity_id.parse::<Uuid>() else {
        laravel::abort!(422, "معرف الكيان غير صالح.");
    };

    Ok((entity_type, entity_id))
}
