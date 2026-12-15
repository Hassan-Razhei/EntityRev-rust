use std::net::IpAddr;

use laravel::model::{BelongsTo, Faker, IntoCreate, MorphTo, MorphType, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::relations::InteractionEntity;
use crate::models::{Book, User};

/// An immutable audit entry describing a change to one entity.
///
/// The table carries `created_at` only, and the model is read-only in this application.
#[model]
pub struct Activity {
    pub id: Uuid,
    pub user_id: Option<Uuid>,
    pub entity_type: MorphType<InteractionEntity>,
    pub entity_id: Uuid,
    pub activity_type: String,
    pub batch_uuid: Option<Uuid>,
    pub description: Option<String>,
    pub changes: Option<serde_json::Value>,
    pub ip_address: Option<IpAddr>,
    pub user_agent: Option<String>,
    pub created_at: Timestamp,

    #[belongs_to]
    pub user: BelongsTo<Option<User>>,
    #[morph_to]
    pub entity: MorphTo<InteractionEntity>,
}

#[factory(Activity)]
pub struct ActivityFactory;

impl ActivityFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Activity> {
        create!(Activity {
            activity_type: "created",
            description: fake.sentence(),
            entity: Book::factory(),
        })
    }

    pub fn by(self, user: &User) -> Self {
        let user_id = user.id;

        self.state(move |activity, _| activity.user_id(Some(user_id)))
    }

    pub fn of_type(self, activity_type: &str) -> Self {
        let activity_type = activity_type.to_owned();

        self.state(move |activity, _| activity.activity_type(activity_type.clone()))
    }

    pub fn described(self, description: &str) -> Self {
        let description = description.to_owned();

        self.state(move |activity, _| activity.description(Some(description.clone())))
    }

    pub fn on_book(self, book: &Book) -> Self {
        let book = book.clone();

        self.state(move |activity, _| activity.entity(&book))
    }
}
