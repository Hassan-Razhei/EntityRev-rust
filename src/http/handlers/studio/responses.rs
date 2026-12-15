use laravel::http::{IntoResponse, Json, Response, StatusCode};

use crate::actions::studio::locks::LockConflict;

/// The `423 Locked` body shared by every lock-aware endpoint.
pub fn lock_conflict(conflict: LockConflict) -> Response {
    (
        StatusCode::LOCKED,
        Json(serde_json::json!({
            "message": conflict.message,
            "code": "lock_conflict",
            "locked_by": conflict.locked_by,
            "expires_at": conflict.expires_at,
        })),
    )
        .into_response()
}

/// A JSON body with an explicit status, used for the studio's rejection codes.
pub fn status_json(status: u16, body: serde_json::Value) -> Response {
    let status = StatusCode::from_u16(status).unwrap_or(StatusCode::UNPROCESSABLE_ENTITY);

    (status, Json(body)).into_response()
}
