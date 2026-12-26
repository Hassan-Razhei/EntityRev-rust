use laravel::db::Condition;
use laravel::model::{Faker, HasMany, IntoCreate, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::Version;

/// A publishing house of the archive.
///
/// `serial_number` is assigned by the table's sequence and `metadata` defaults to an empty
/// object, so both may be omitted when creating a publisher.
#[model]
pub struct Publisher {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub canonical_urn: Option<String>,
    pub name: String,
    pub slug: String,
    pub country_code: Option<String>,
    pub city: Option<String>,
    pub website_url: Option<String>,
    pub establishment_year: Option<i32>,
    #[default]
    pub is_academic: bool,
    pub logo_path: Option<String>,
    #[default]
    pub metadata: serde_json::Value,
    pub address: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub created_by: Option<Uuid>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[has_many]
    pub versions: HasMany<Version>,
}

impl Publisher {
    /// Publishers that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Publisher::deleted_at.is_null()
    }

    /// A slug for `name` that no publisher, deleted or not, is using yet.
    pub async fn unique_slug(name: &str) -> laravel::Result<String> {
        let base = if name.slug().is_empty() {
            "publisher".to_owned()
        } else {
            name.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Publisher::query().filter(Publisher::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Publisher)]
pub struct PublisherFactory;

impl PublisherFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Publisher> {
        let name = fake.sentence();
        let slug = fake.unique().slug();
        let country_code = fake.country_code();
        let city = fake.city();
        let establishment_year = fake.number(1_800..=2_024_i32);
        let is_academic = fake.boolean(30);

        create!(Publisher {
            name,
            slug,
            country_code: Some(country_code),
            city: Some(city),
            establishment_year: Some(establishment_year),
            is_academic,
        })
    }

    pub fn named(self, name: &str) -> Self {
        let name = name.to_owned();

        self.state(move |publisher, _| publisher.name(name.clone()))
    }
}
