use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, IntoCreate, MorphedByMany, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::relations::Collectable;
use crate::models::{Audio, Book, Manuscript, User, Video};

/// A curated collection of works, owned by a user.
#[model]
pub struct Collection {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub user_id: Option<Uuid>,
    pub name: String,
    pub slug: Option<String>,
    pub description: Option<String>,
    #[default]
    pub is_public: bool,
    #[default]
    pub items_count: i32,
    pub canonical_urn: Option<String>,
    pub parent_id: Option<Uuid>,
    pub cover_path: Option<String>,
    #[default]
    pub metadata: serde_json::Value,
    pub created_by: Option<Uuid>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[belongs_to]
    pub user: BelongsTo<Option<User>>,
    #[morphed_by_many(Collectable::entity)]
    pub books: MorphedByMany<Book, Collectable>,
    #[morphed_by_many(Collectable::entity)]
    pub manuscripts: MorphedByMany<Manuscript, Collectable>,
    #[morphed_by_many(Collectable::entity)]
    pub audios: MorphedByMany<Audio, Collectable>,
    #[morphed_by_many(Collectable::entity)]
    pub videos: MorphedByMany<Video, Collectable>,
}

impl Collection {
    /// Collections that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Collection::deleted_at.is_null()
    }

    /// A slug for `name` that no collection, deleted or not, is using yet.
    pub async fn unique_slug(name: &str) -> laravel::Result<String> {
        let base = if name.slug().is_empty() {
            "collection".to_owned()
        } else {
            name.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Collection::query().filter(Collection::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Collection)]
pub struct CollectionFactory;

impl CollectionFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Collection> {
        let name = fake.sentence();
        let slug = fake.unique().slug();

        create!(Collection { name, slug: Some(slug) })
    }

    pub fn named(self, name: &str) -> Self {
        let name = name.to_owned();

        self.state(move |collection, _| collection.name(name.clone()))
    }
}
