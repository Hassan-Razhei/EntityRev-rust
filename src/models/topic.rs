use laravel::db::Condition;
use laravel::model::{BelongsTo, BelongsToMany, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::Book;

/// A node of the subject tree.
#[model]
pub struct Topic {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub parent_id: Option<Uuid>,
    pub canonical_urn: Option<String>,
    #[default]
    pub metadata: serde_json::Value,
    pub created_by: Option<Uuid>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[belongs_to]
    pub parent: BelongsTo<Option<Topic>>,
    #[has_many(foreign_key = "parent_id")]
    pub children: HasMany<Topic>,
    #[belongs_to_many]
    pub books: BelongsToMany<Book>,
}

impl Topic {
    /// Topics that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Topic::deleted_at.is_null()
    }

    /// A slug for `name` that no topic, deleted or not, is using yet.
    pub async fn unique_slug(name: &str) -> laravel::Result<String> {
        let base = if name.slug().is_empty() {
            "topic".to_owned()
        } else {
            name.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Topic::query().filter(Topic::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Topic)]
pub struct TopicFactory;

impl TopicFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Topic> {
        let name = fake.sentence();
        let slug = fake.unique().slug();

        create!(Topic { name, slug })
    }

    pub fn named(self, name: &str) -> Self {
        let name = name.to_owned();

        self.state(move |topic, _| topic.name(name.clone()))
    }

    pub fn child_of(self, parent: &Topic) -> Self {
        let parent_id = parent.id;

        self.state(move |topic, _| topic.parent_id(Some(parent_id)))
    }
}
