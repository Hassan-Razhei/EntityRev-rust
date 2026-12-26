use laravel::db::Condition;
use laravel::model::{Faker, IntoCreate, MorphedByMany, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::relations::Authorable;
use crate::models::{Audio, Book, Manuscript, Video};

/// A biographical figure of the archive.
///
/// `serial_number` is assigned by the table's sequence and `metadata` defaults to an empty
/// object, so both may be omitted when creating an author.
#[model]
pub struct Author {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub canonical_urn: Option<String>,
    pub full_name: String,
    pub famous_name: String,
    pub kunya: Option<String>,
    pub laqab: Option<String>,
    pub nisba: Option<String>,
    pub slug: String,
    pub birth_hijri_year: Option<i32>,
    pub death_hijri_year: Option<i32>,
    pub birth_gregorian_year: Option<i32>,
    pub death_gregorian_year: Option<i32>,
    pub century_hijri: Option<i16>,
    pub madhab: Option<String>,
    pub original_region: Option<String>,
    pub bio: Option<String>,
    pub viaf_id: Option<String>,
    pub wikidata_id: Option<String>,
    #[default]
    pub is_verified: bool,
    pub avatar_path: Option<String>,
    #[default]
    pub metadata: serde_json::Value,
    #[default]
    pub is_classical: bool,
    pub created_by: Option<Uuid>,
    #[default]
    pub views_count: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[morphed_by_many(Authorable::authorable)]
    pub books: MorphedByMany<Book>,
    #[morphed_by_many(Authorable::authorable)]
    pub manuscripts: MorphedByMany<Manuscript>,
    #[morphed_by_many(Authorable::authorable)]
    pub audios: MorphedByMany<Audio>,
    #[morphed_by_many(Authorable::authorable)]
    pub videos: MorphedByMany<Video>,
}

impl Author {
    /// Authors that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Author::deleted_at.is_null()
    }

    /// A slug for `name` that no author, deleted or not, is using yet.
    pub async fn unique_slug(name: &str) -> laravel::Result<String> {
        let base = if name.slug().is_empty() {
            "author".to_owned()
        } else {
            name.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Author::query().filter(Author::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Author)]
pub struct AuthorFactory;

impl AuthorFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Author> {
        let full_name = fake.name();
        let famous_name = fake.word();
        let slug = fake.unique().slug();
        let birth_hijri_year = fake.number(100..=1_400_i32);
        let death_hijri_year = fake.number(150..=1_446_i32);
        let century_hijri = fake.number(1..=15_i16);
        let madhab = fake.pick(&["شافعي", "مالكي", "حنفي", "حنبلي", "معتزلي"]).to_string();
        let original_region = fake.country();
        let bio = fake.paragraph();

        create!(Author {
            full_name,
            famous_name,
            slug,
            birth_hijri_year: Some(birth_hijri_year),
            death_hijri_year: Some(death_hijri_year),
            century_hijri: Some(century_hijri),
            madhab: Some(madhab),
            original_region: Some(original_region),
            bio: Some(bio),
        })
    }

    pub fn named(self, name: &str) -> Self {
        let name = name.to_owned();

        self.state(move |author, _| author.full_name(name.clone()).famous_name(name.clone()))
    }
}
