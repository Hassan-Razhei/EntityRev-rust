use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, MorphedByMany, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::relations::Categorizable;
use crate::models::{Audio, Book, Manuscript, Video};

/// A node of the category tree.
///
/// The table's `path` (ltree) column is maintained by a database trigger, so it is deliberately
/// not mapped here.
#[model]
pub struct Category {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub parent_id: Option<Uuid>,
    #[default]
    pub depth: i16,
    #[default]
    pub order_index: i32,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub canonical_urn: Option<String>,
    #[default]
    pub is_active: bool,
    #[default]
    pub metadata: serde_json::Value,
    pub created_by: Option<Uuid>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[belongs_to]
    pub parent: BelongsTo<Option<Category>>,
    #[has_many(foreign_key = "parent_id")]
    pub children: HasMany<Category>,
    #[morphed_by_many(Categorizable::entity)]
    pub books: MorphedByMany<Book, Categorizable>,
    #[morphed_by_many(Categorizable::entity)]
    pub manuscripts: MorphedByMany<Manuscript, Categorizable>,
    #[morphed_by_many(Categorizable::entity)]
    pub audios: MorphedByMany<Audio, Categorizable>,
    #[morphed_by_many(Categorizable::entity)]
    pub videos: MorphedByMany<Video, Categorizable>,
}

impl Category {
    /// Categories that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Category::deleted_at.is_null()
    }

    /// A slug for `name` that no category, deleted or not, is using yet.
    pub async fn unique_slug(name: &str) -> laravel::Result<String> {
        let base = if name.slug().is_empty() {
            "category".to_owned()
        } else {
            name.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Category::query().filter(Category::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Category)]
pub struct CategoryFactory;

impl CategoryFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Category> {
        let name = fake.sentence();
        let slug = fake.unique().slug();

        create!(Category { name, slug })
    }

    pub fn named(self, name: &str) -> Self {
        let name = name.to_owned();

        self.state(move |category, _| category.name(name.clone()))
    }

    pub fn child_of(self, parent: &Category) -> Self {
        let parent_id = parent.id;

        self.state(move |category, _| category.parent_id(Some(parent_id)))
    }
}
