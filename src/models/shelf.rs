use laravel::model::{Faker, HasMany, IntoCreate, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;

use crate::models::Version;

/// A physical shelf of a library.
#[model]
pub struct Shelf {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub library_name: Option<String>,
    pub hall_name: Option<String>,
    pub cabinet_number: Option<String>,
    pub shelf_number: Option<String>,
    pub description: Option<String>,
    pub capacity: Option<i32>,
    #[default]
    pub metadata: serde_json::Value,
    pub created_by: Option<Uuid>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[has_many]
    pub versions: HasMany<Version>,
}

impl Shelf {
    /// A slug for `name` that no shelf is using yet.
    pub async fn unique_slug(name: &str) -> laravel::Result<String> {
        let base = if name.slug().is_empty() {
            "shelf".to_owned()
        } else {
            name.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Shelf::query().filter(Shelf::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Shelf)]
pub struct ShelfFactory;

impl ShelfFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Shelf> {
        let name = fake.sentence();
        let slug = fake.unique().slug();

        create!(Shelf { name, slug })
    }

    pub fn named(self, name: &str) -> Self {
        let name = name.to_owned();

        self.state(move |shelf, _| shelf.name(name.clone()))
    }

    pub fn at(self, library: &str, shelf_number: &str) -> Self {
        let library = library.to_owned();
        let shelf_number = shelf_number.to_owned();

        self.state(move |shelf, _| shelf.library_name(library.clone()).shelf_number(shelf_number.clone()))
    }
}
