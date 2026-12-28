use laravel::db;
use laravel::model::{create, update};
use laravel::prelude::OrAbort;
use laravel::str::Uuid;
use laravel::time::{Dates, Timestamp, ToSpan};
use serde::Serialize;

use crate::models::{DocumentLock, LOCK_HEARTBEAT_SECONDS, LOCK_TTL_SECONDS, StudioEntityType, StudioLock};

/// Why a lock operation failed: either another editor holds the lease, or the database did.
pub enum LockFailure {
    Conflict(LockConflict),
    Error(laravel::Error),
}

/// A held or refused lock lease, reported to clients as a `423 Locked` payload.
#[derive(Clone, Debug, thiserror::Error)]
#[error("{message}")]
pub struct LockConflict {
    pub message: String,
    pub locked_by: Option<Uuid>,
    pub expires_at: Option<Timestamp>,
}

impl LockConflict {
    fn held_by(lock_user: Uuid, expires_at: Timestamp) -> Self {
        Self {
            message: "العقدة أو المستند محجوز لمستخدم آخر حالياً.".to_owned(),
            locked_by: Some(lock_user),
            expires_at: Some(expires_at),
        }
    }

    fn missing(message: &str) -> Self {
        Self {
            message: message.to_owned(),
            locked_by: None,
            expires_at: None,
        }
    }
}

/// The lease returned after acquiring or renewing a node lock.
#[derive(Debug, Serialize)]
pub struct LockPayload {
    pub lock_token: String,
    pub expires_at: Timestamp,
    pub heartbeat_interval: i64,
}

/// The lease returned after acquiring or renewing a document lock.
#[derive(Debug, Serialize)]
pub struct DocumentLockPayload {
    pub lock_token: String,
    pub expires_at: Timestamp,
    pub heartbeat_interval: i64,
    pub scope: &'static str,
    pub entity_type: StudioEntityType,
    pub entity_id: Uuid,
}

impl LockFailure {
    /// Split a framework error into a lock conflict or a real failure.
    fn classify<T>(result: laravel::Result<T>) -> Result<T, Self> {
        result.map_err(|error| match error.downcast_ref::<LockConflict>() {
            Some(conflict) => Self::Conflict(conflict.clone()),
            None => Self::Error(error),
        })
    }
}

fn now_timestamp(now: &laravel::time::ZonedDateTime) -> Timestamp {
    Timestamp::from(now.clone())
}

fn expires_at(now: &laravel::time::ZonedDateTime) -> laravel::time::ZonedDateTime {
    now.plus(LOCK_TTL_SECONDS.seconds())
}

fn conflict_error(conflict: LockConflict) -> laravel::Error {
    laravel::Error::new(423, conflict)
}

/// Reserve or renew the edit lock of `node_id` for `user_id`.
pub async fn acquire_studio_lock(node_id: Uuid, user_id: Uuid) -> Result<LockPayload, LockFailure> {
    LockFailure::classify(
        db::transaction(async |_| {
            let now = laravel::now();
            let existing = StudioLock::query()
                .filter(StudioLock::node_id.eq(node_id))
                .lock_for_update()
                .first()
                .await?;

            let mut lock = match existing {
                Some(lock) => lock,
                None => {
                    let token = laravel::str::random(64);
                    StudioLock::first_or_create(
                        StudioLock::node_id.eq(node_id),
                        create!(StudioLock {
                            user_id,
                            lock_token: &token,
                            expires_at: expires_at(&now),
                            ..
                        }),
                    )
                    .await?;
                    StudioLock::query()
                        .filter(StudioLock::node_id.eq(node_id))
                        .lock_for_update()
                        .first()
                        .await?
                        .or_abort(500)?
                }
            };

            if lock.expires_at > now_timestamp(&now) {
                if lock.user_id != user_id {
                    return Err(conflict_error(LockConflict::held_by(lock.user_id, lock.expires_at)));
                }

                let expires_at = expires_at(&now);
                update!(lock {
                    expires_at: expires_at.clone()
                })
                .await?;

                return Ok(LockPayload {
                    lock_token: lock.lock_token.clone(),
                    expires_at: Timestamp::from(expires_at),
                    heartbeat_interval: LOCK_HEARTBEAT_SECONDS,
                });
            }

            let token = laravel::str::random(64);
            let expires_at = expires_at(&now);
            update!(lock {
                user_id,
                lock_token: &token,
                locked_at: &now,
                expires_at: expires_at.clone(),
            })
            .await?;

            Ok(LockPayload {
                lock_token: token,
                expires_at: Timestamp::from(expires_at),
                heartbeat_interval: LOCK_HEARTBEAT_SECONDS,
            })
        })
        .await,
    )
}

/// Renew a node lock that matches the holder and token.
pub async fn heartbeat_studio_lock(node_id: Uuid, user_id: Uuid, lock_token: &str) -> Result<LockPayload, LockFailure> {
    LockFailure::classify(
        db::transaction(async |_| {
            let now = laravel::now();
            let Some(mut lock) = StudioLock::query()
                .filter(StudioLock::node_id.eq(node_id))
                .lock_for_update()
                .first()
                .await?
            else {
                return Err(conflict_error(LockConflict::missing(
                    "القفل غير موجود أو انتهت صلاحيته.",
                )));
            };

            if lock.user_id != user_id || lock.lock_token != lock_token || lock.expires_at <= now_timestamp(&now) {
                return Err(conflict_error(LockConflict::held_by(lock.user_id, lock.expires_at)));
            }

            let expires_at = expires_at(&now);
            update!(lock {
                expires_at: expires_at.clone()
            })
            .await?;

            Ok(LockPayload {
                lock_token: lock.lock_token.clone(),
                expires_at: Timestamp::from(expires_at),
                heartbeat_interval: LOCK_HEARTBEAT_SECONDS,
            })
        })
        .await,
    )
}

/// Free a node lock held by `user_id` with `lock_token`.
pub async fn release_studio_lock(node_id: Uuid, user_id: Uuid, lock_token: &str) -> Result<(), LockFailure> {
    LockFailure::classify(
        db::transaction(async |_| {
            let Some(lock) = StudioLock::query()
                .filter(StudioLock::node_id.eq(node_id))
                .lock_for_update()
                .first()
                .await?
            else {
                return Err(conflict_error(LockConflict::missing("القفل غير موجود.")));
            };

            if lock.user_id != user_id || lock.lock_token != lock_token {
                return Err(conflict_error(LockConflict::held_by(lock.user_id, lock.expires_at)));
            }

            lock.delete().await?;

            Ok(())
        })
        .await,
    )
}

/// Refuse a save while another user holds an active document lock on the entity.
pub async fn ensure_document_writable_by(
    entity_type: StudioEntityType,
    entity_id: Uuid,
    user_id: Option<Uuid>,
) -> Result<(), LockFailure> {
    let Some(lock) = DocumentLock::query()
        .filter(DocumentLock::entity_type.eq(entity_type) & DocumentLock::entity_id.eq(entity_id))
        .first()
        .await
        .map_err(LockFailure::Error)?
    else {
        return Ok(());
    };

    if lock.expires_at > Timestamp::from(laravel::now()) && Some(lock.user_id) != user_id {
        return Err(LockFailure::Conflict(LockConflict {
            message: "المستند محجوز لمستخدم آخر حالياً.".to_owned(),
            locked_by: Some(lock.user_id),
            expires_at: Some(lock.expires_at),
        }));
    }

    Ok(())
}

/// Refuse a save that did not present the token of an active node lock held by another user.
pub async fn ensure_node_writable_by(node_id: Uuid, user_id: Option<Uuid>) -> Result<(), LockFailure> {
    let Some(lock) = StudioLock::query()
        .filter(StudioLock::node_id.eq(node_id))
        .first()
        .await
        .map_err(LockFailure::Error)?
    else {
        return Ok(());
    };

    if lock.expires_at > Timestamp::from(laravel::now()) && Some(lock.user_id) != user_id {
        return Err(LockFailure::Conflict(LockConflict::held_by(
            lock.user_id,
            lock.expires_at,
        )));
    }

    Ok(())
}

/// Check that `user_id` still holds an unexpired lock on `node_id`.
///
/// Meant to be called inside the save transaction, so the checked row stays locked until commit.
pub async fn assert_studio_lock(node_id: Uuid, user_id: Uuid, lock_token: &str) -> Result<(), LockFailure> {
    let lock = StudioLock::query()
        .filter(StudioLock::node_id.eq(node_id))
        .lock_for_update()
        .first()
        .await
        .map_err(LockFailure::Error)?;

    match lock {
        Some(lock) if lock.is_held_by(user_id, lock_token) => Ok(()),
        Some(lock) => Err(LockFailure::Conflict(LockConflict::held_by(
            lock.user_id,
            lock.expires_at,
        ))),
        None => Err(LockFailure::Conflict(LockConflict::missing(
            "القفل غير موجود أو انتهت صلاحيته.",
        ))),
    }
}

/// Reserve or renew the full-document lock of one entity.
pub async fn acquire_document_lock(
    entity_type: StudioEntityType,
    entity_id: Uuid,
    user_id: Uuid,
) -> Result<DocumentLockPayload, LockFailure> {
    LockFailure::classify(
        db::transaction(async |_| {
            let now = laravel::now();
            let scope = DocumentLock::entity_type.eq(entity_type) & DocumentLock::entity_id.eq(entity_id);
            let existing = DocumentLock::query()
                .filter(scope.clone())
                .lock_for_update()
                .first()
                .await?;

            let mut lock = match existing {
                Some(lock) => lock,
                None => {
                    let token = laravel::str::random(64);
                    DocumentLock::first_or_create(
                        scope.clone(),
                        create!(DocumentLock {
                            user_id,
                            lock_token: &token,
                            expires_at: expires_at(&now),
                            ..
                        }),
                    )
                    .await?;
                    DocumentLock::query()
                        .filter(scope)
                        .lock_for_update()
                        .first()
                        .await?
                        .or_abort(500)?
                }
            };

            if lock.expires_at > now_timestamp(&now) {
                if lock.user_id != user_id {
                    return Err(conflict_error(LockConflict::held_by(lock.user_id, lock.expires_at)));
                }

                let expires_at = expires_at(&now);
                update!(lock {
                    expires_at: expires_at.clone()
                })
                .await?;

                return Ok(document_payload(&lock, expires_at, entity_type, entity_id));
            }

            let token = laravel::str::random(64);
            let expires_at = expires_at(&now);
            update!(lock {
                user_id,
                lock_token: &token,
                locked_at: &now,
                expires_at: expires_at.clone(),
            })
            .await?;

            lock.lock_token = token;
            Ok(document_payload(&lock, expires_at, entity_type, entity_id))
        })
        .await,
    )
}

/// Renew a document lock that matches the holder and token.
pub async fn heartbeat_document_lock(
    entity_type: StudioEntityType,
    entity_id: Uuid,
    user_id: Uuid,
    lock_token: &str,
) -> Result<DocumentLockPayload, LockFailure> {
    LockFailure::classify(
        db::transaction(async |_| {
            let now = laravel::now();
            let Some(mut lock) = DocumentLock::query()
                .filter(DocumentLock::entity_type.eq(entity_type) & DocumentLock::entity_id.eq(entity_id))
                .lock_for_update()
                .first()
                .await?
            else {
                return Err(conflict_error(LockConflict::missing(
                    "قفل المستند غير موجود أو انتهت صلاحيته.",
                )));
            };

            if lock.user_id != user_id || lock.lock_token != lock_token || lock.expires_at <= now_timestamp(&now) {
                return Err(conflict_error(LockConflict::held_by(lock.user_id, lock.expires_at)));
            }

            let expires_at = expires_at(&now);
            update!(lock {
                expires_at: expires_at.clone()
            })
            .await?;

            Ok(document_payload(&lock, expires_at, entity_type, entity_id))
        })
        .await,
    )
}

/// Free a document lock held by `user_id` with `lock_token`.
pub async fn release_document_lock(
    entity_type: StudioEntityType,
    entity_id: Uuid,
    user_id: Uuid,
    lock_token: &str,
) -> Result<(), LockFailure> {
    LockFailure::classify(
        db::transaction(async |_| {
            let Some(lock) = DocumentLock::query()
                .filter(DocumentLock::entity_type.eq(entity_type) & DocumentLock::entity_id.eq(entity_id))
                .lock_for_update()
                .first()
                .await?
            else {
                return Err(conflict_error(LockConflict::missing("قفل المستند غير موجود.")));
            };

            if lock.user_id != user_id || lock.lock_token != lock_token {
                return Err(conflict_error(LockConflict::held_by(lock.user_id, lock.expires_at)));
            }

            lock.delete().await?;

            Ok(())
        })
        .await,
    )
}

/// Check that `user_id` still holds an unexpired document lock.
pub async fn assert_document_lock(
    entity_type: StudioEntityType,
    entity_id: Uuid,
    user_id: Uuid,
    lock_token: &str,
) -> Result<(), LockFailure> {
    let lock = DocumentLock::query()
        .filter(DocumentLock::entity_type.eq(entity_type) & DocumentLock::entity_id.eq(entity_id))
        .lock_for_update()
        .first()
        .await
        .map_err(LockFailure::Error)?;

    match lock {
        Some(lock) if lock.is_held_by(user_id, lock_token) => Ok(()),
        Some(lock) => Err(LockFailure::Conflict(LockConflict::held_by(
            lock.user_id,
            lock.expires_at,
        ))),
        None => Err(LockFailure::Conflict(LockConflict::missing(
            "قفل المستند غير موجود أو انتهت صلاحيته.",
        ))),
    }
}

/// Delete expired locks and node locks whose holder no longer exists.
///
/// Returns the deleted node and document lock counts.
pub async fn cleanup_expired_locks() -> laravel::Result<(i64, u64)> {
    let node_locks: Option<i64> = db::query!("SELECT cleanup_orphaned_locks() AS deleted_count")
        .scalar()
        .await?;
    let document_locks = DocumentLock::query()
        .filter(DocumentLock::is_expired())
        .delete()
        .await?;

    Ok((node_locks.unwrap_or_default(), document_locks))
}

fn document_payload(
    lock: &DocumentLock,
    expires_at: laravel::time::ZonedDateTime,
    entity_type: StudioEntityType,
    entity_id: Uuid,
) -> DocumentLockPayload {
    DocumentLockPayload {
        lock_token: lock.lock_token.clone(),
        expires_at: Timestamp::from(expires_at),
        heartbeat_interval: LOCK_HEARTBEAT_SECONDS,
        scope: "document",
        entity_type,
        entity_id,
    }
}
