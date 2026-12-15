use laravel::db::Condition;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::str::Uuid;
use laravel::time::{Dates, Timestamp, ToSpan};

use crate::models::StudioEntityType;

/// How long a lock stays valid without a heartbeat.
pub const LOCK_TTL_SECONDS: i64 = 45;

/// How often a holder should renew its lock.
pub const LOCK_HEARTBEAT_SECONDS: i64 = 30;

/// The temporary edit lock of a single content node, keyed by the node itself.
#[model]
pub struct StudioLock {
    #[key]
    pub node_id: Uuid,
    pub user_id: Uuid,
    pub lock_token: String,
    #[default]
    pub locked_at: Timestamp,
    pub expires_at: Timestamp,
}

impl StudioLock {
    /// Locks whose lease has run out and may be taken over.
    pub fn is_expired() -> Condition {
        StudioLock::expires_at.lt(laravel::now())
    }

    /// Whether this lock is still held and belongs to `user_id` with `lock_token`.
    pub fn is_held_by(&self, user_id: Uuid, lock_token: &str) -> bool {
        self.user_id == user_id && self.lock_token == lock_token && self.expires_at > Timestamp::from(laravel::now())
    }
}

#[factory(StudioLock)]
pub struct StudioLockFactory;

impl StudioLockFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<StudioLock> {
        create!(StudioLock {
            node_id: fake.uuid(),
            user_id: fake.uuid(),
            lock_token: laravel::str::random(64),
            expires_at: laravel::now().plus(LOCK_TTL_SECONDS.seconds()),
        })
    }
}

/// The edit lock of a whole document (full view), unique per entity.
#[model]
pub struct DocumentLock {
    pub id: i64,
    pub entity_type: StudioEntityType,
    pub entity_id: Uuid,
    pub user_id: Uuid,
    pub lock_token: String,
    #[default]
    pub locked_at: Timestamp,
    pub expires_at: Timestamp,
    pub created_at: Option<Timestamp>,
    pub updated_at: Option<Timestamp>,
}

impl DocumentLock {
    /// Locks whose lease has run out and may be taken over.
    pub fn is_expired() -> Condition {
        DocumentLock::expires_at.lt(laravel::now())
    }

    /// Whether this lock is still held and belongs to `user_id` with `lock_token`.
    pub fn is_held_by(&self, user_id: Uuid, lock_token: &str) -> bool {
        self.user_id == user_id && self.lock_token == lock_token && self.expires_at > Timestamp::from(laravel::now())
    }
}

#[factory(DocumentLock)]
pub struct DocumentLockFactory;

impl DocumentLockFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<DocumentLock> {
        create!(DocumentLock {
            entity_type: StudioEntityType::Book,
            entity_id: fake.uuid(),
            user_id: fake.uuid(),
            lock_token: laravel::str::random(64),
            expires_at: laravel::now().plus(LOCK_TTL_SECONDS.seconds()),
        })
    }
}
