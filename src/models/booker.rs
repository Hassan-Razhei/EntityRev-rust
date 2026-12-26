use laravel::Enum;
use laravel::db::Condition;
use laravel::model::{Faker, IntoCreate, MorphedByMany, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::relations::Bookable;
use crate::models::{Audio, Book, Manuscript, Video};

/// The kind of contributor a booker record describes, matching the table's check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum BookerType {
    #[default]
    Person,
    Organization,
    Committee,
    Academy,
}

impl BookerType {
    /// Every type, in the order the check constraint lists them.
    pub const ALL: [Self; 4] = [Self::Person, Self::Organization, Self::Committee, Self::Academy];

    /// The type's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Person => "شخص",
            Self::Organization => "مؤسسة",
            Self::Committee => "لجنة",
            Self::Academy => "مجمع علمي",
        }
    }
}

/// A contributor to the archive's works: a person, organization, committee or academy.
#[model]
pub struct Booker {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub canonical_urn: Option<String>,
    pub name: String,
    pub full_name: Option<String>,
    pub slug: String,
    #[column("type")]
    #[default]
    pub booker_type: BookerType,
    pub death_hijri_year: Option<i32>,
    pub country: Option<String>,
    pub bio: Option<String>,
    pub era: Option<String>,
    pub city: Option<String>,
    pub created_by: Option<Uuid>,
    #[default]
    pub metadata: serde_json::Value,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[morphed_by_many(Bookable::bookable)]
    pub books: MorphedByMany<Book>,
    #[morphed_by_many(Bookable::bookable)]
    pub manuscripts: MorphedByMany<Manuscript>,
    #[morphed_by_many(Bookable::bookable)]
    pub audios: MorphedByMany<Audio>,
    #[morphed_by_many(Bookable::bookable)]
    pub videos: MorphedByMany<Video>,
}

impl Booker {
    /// Bookers that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Booker::deleted_at.is_null()
    }

    /// A slug for `name` that no booker, deleted or not, is using yet.
    pub async fn unique_slug(name: &str) -> laravel::Result<String> {
        let base = if name.slug().is_empty() {
            "booker".to_owned()
        } else {
            name.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Booker::query().filter(Booker::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Booker)]
pub struct BookerFactory;

impl BookerFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Booker> {
        let name = fake.name();
        let slug = fake.unique().slug();

        create!(Booker { name, slug })
    }

    pub fn named(self, name: &str) -> Self {
        let name = name.to_owned();

        self.state(move |booker, _| booker.name(name.clone()))
    }

    pub fn of_type(self, booker_type: BookerType) -> Self {
        self.state(move |booker, _| booker.booker_type(booker_type))
    }
}
