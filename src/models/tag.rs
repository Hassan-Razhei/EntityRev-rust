use laravel::model::{Faker, IntoCreate, MorphedByMany, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::relations::Tagging;
use crate::models::{Audio, Book, Manuscript, Video};

/// A free-form label that can be attached to any content entity.
#[model]
pub struct Tag {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub name: String,
    pub slug: String,
    #[column("type")]
    #[default]
    pub tag_type: String,
    #[default]
    pub metadata: serde_json::Value,
    pub created_by: Option<Uuid>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[morphed_by_many(Tagging::entity)]
    pub books: MorphedByMany<Book>,
    #[morphed_by_many(Tagging::entity)]
    pub manuscripts: MorphedByMany<Manuscript>,
    #[morphed_by_many(Tagging::entity)]
    pub audios: MorphedByMany<Audio>,
    #[morphed_by_many(Tagging::entity)]
    pub videos: MorphedByMany<Video>,
}

impl Tag {
    /// A slug for `name` that no tag is using yet.
    pub async fn unique_slug(name: &str) -> laravel::Result<String> {
        let base = if name.slug().is_empty() {
            "tag".to_owned()
        } else {
            name.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Tag::query().filter(Tag::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Tag)]
pub struct TagFactory;

impl TagFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Tag> {
        let name = fake.sentence();
        let slug = fake.unique().slug();

        create!(Tag { name, slug })
    }

    pub fn named(self, name: &str) -> Self {
        let name = name.to_owned();

        self.state(move |tag, _| tag.name(name.clone()))
    }

    pub fn of_type(self, tag_type: &str) -> Self {
        let tag_type = tag_type.to_owned();

        self.state(move |tag, _| tag.tag_type(tag_type.clone()))
    }
}
