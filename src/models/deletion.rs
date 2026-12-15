use laravel::model::{BelongsTo, Faker, IntoCreate, MorphTo, MorphType, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::relations::InteractionEntity;
use crate::models::{Book, User};

/// A snapshot of one deleted record, kept for the trash bin.
///
/// The table carries `deleted_at` only, and the model is read-only in this application.
#[model]
pub struct Deletion {
    pub id: Uuid,
    pub entity_type: MorphType<InteractionEntity>,
    pub entity_id: Uuid,
    pub user_id: Option<Uuid>,
    pub reason: Option<String>,
    pub snapshot_data: serde_json::Value,
    #[default]
    pub deleted_at: Timestamp,

    #[belongs_to]
    pub user: BelongsTo<Option<User>>,
    #[morph_to]
    pub entity: MorphTo<InteractionEntity>,
}

#[factory(Deletion)]
pub struct DeletionFactory;

impl DeletionFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Deletion> {
        create!(Deletion {
            reason: fake.sentence(),
            snapshot_data: serde_json::json!({}),
            entity: Book::factory(),
        })
    }

    pub fn by(self, user: &User) -> Self {
        let user_id = user.id;

        self.state(move |deletion, _| deletion.user_id(Some(user_id)))
    }

    pub fn on_book(self, book: &Book) -> Self {
        let book = book.clone();

        self.state(move |deletion, _| deletion.entity(&book))
    }

    pub fn with_snapshot(self, snapshot_data: serde_json::Value) -> Self {
        self.state(move |deletion, _| deletion.snapshot_data(snapshot_data.clone()))
    }

    pub fn reasoned(self, reason: &str) -> Self {
        let reason = reason.to_owned();

        self.state(move |deletion, _| deletion.reason(Some(reason.clone())))
    }
}
