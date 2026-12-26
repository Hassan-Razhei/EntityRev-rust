use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, MorphedByMany, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::relations::Seriable;
use crate::models::{Audio, Author, Book, Manuscript, Video};

/// An ordered series that groups works together.
#[model]
pub struct Series {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub title: String,
    pub slug: Option<String>,
    pub description: Option<String>,
    pub author_id: Option<Uuid>,
    #[default]
    pub items_count: i32,
    #[default]
    pub order_column: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,
    pub parent_id: Option<Uuid>,
    pub kind: Option<String>,
    pub canonical_urn: Option<String>,
    #[default]
    pub metadata: serde_json::Value,
    pub created_by: Option<Uuid>,

    #[belongs_to]
    pub author: BelongsTo<Option<Author>>,
    #[belongs_to]
    pub parent: BelongsTo<Option<Series>>,
    #[has_many(foreign_key = "parent_id")]
    pub children: HasMany<Series>,
    #[morphed_by_many(Seriable::entity)]
    pub books: MorphedByMany<Book, Seriable>,
    #[morphed_by_many(Seriable::entity)]
    pub manuscripts: MorphedByMany<Manuscript, Seriable>,
    #[morphed_by_many(Seriable::entity)]
    pub audios: MorphedByMany<Audio, Seriable>,
    #[morphed_by_many(Seriable::entity)]
    pub videos: MorphedByMany<Video, Seriable>,
}

impl Series {
    /// Series that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Series::deleted_at.is_null()
    }

    /// A slug for `title` that no series, deleted or not, is using yet.
    pub async fn unique_slug(title: &str) -> laravel::Result<String> {
        let base = if title.slug().is_empty() {
            "series".to_owned()
        } else {
            title.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Series::query().filter(Series::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Series)]
pub struct SeriesFactory;

impl SeriesFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Series> {
        let title = fake.sentence();
        let slug = fake.unique().slug();

        create!(Series {
            title,
            slug: Some(slug)
        })
    }

    pub fn titled(self, title: &str) -> Self {
        let title = title.to_owned();

        self.state(move |series, _| series.title(title.clone()))
    }

    pub fn with_kind(self, kind: &str) -> Self {
        let kind = kind.to_owned();

        self.state(move |series, _| series.kind(Some(kind.clone())))
    }

    pub fn child_of(self, parent: &Series) -> Self {
        let parent_id = parent.id;

        self.state(move |series, _| series.parent_id(Some(parent_id)))
    }
}
