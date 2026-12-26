use laravel::db::Condition;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::numeric::Decimal;
use laravel::str::Uuid;
use laravel::time::Timestamp;

/// Where a user stopped reading inside one entity's content.
///
/// One row is kept per user and entity; saving again moves it.
#[model]
pub struct ReadingPosition {
    pub id: Uuid,
    pub user_id: Uuid,
    pub entity_type: String,
    pub entity_id: Uuid,
    pub node_id: Option<Uuid>,
    pub node_slug: Option<String>,
    pub anchor_id: Option<String>,
    pub page_number: Option<i32>,
    pub folio_number: Option<i32>,
    pub folio_side: Option<String>,
    pub playback_position_ms: Option<i64>,
    pub device_info: Option<String>,
    #[default]
    pub scroll_offset: i32,
    pub timestamp: Option<Decimal>,
    #[default]
    pub progress_percentage: Decimal,
    #[default]
    pub last_read_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,
}

impl ReadingPosition {
    /// Positions that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        ReadingPosition::deleted_at.is_null()
    }
}

#[factory(ReadingPosition)]
pub struct ReadingPositionFactory;

impl ReadingPositionFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<ReadingPosition> {
        create!(ReadingPosition {
            user_id: fake.uuid(),
            entity_type: "book".to_owned(),
            entity_id: fake.uuid(),
        })
    }

    pub fn for_entity(self, user_id: Uuid, entity_type: &str, entity_id: Uuid) -> Self {
        let entity_type = entity_type.to_owned();

        self.state(move |position, _| {
            position
                .user_id(user_id)
                .entity_type(entity_type.clone())
                .entity_id(entity_id)
        })
    }

    pub fn at_offset(self, scroll_offset: i32) -> Self {
        self.state(move |position, _| position.scroll_offset(scroll_offset))
    }
}
