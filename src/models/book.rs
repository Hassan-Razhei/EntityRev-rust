use laravel::Enum;
use laravel::db::Condition;
use laravel::model::{Faker, IntoCreate, MorphKey, MorphToMany, create, factory, join_row, model, morph};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Author, Category};

/// The editorial status of a book, matching the table's check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum BookStatus {
    #[default]
    Draft,
    Transcribed,
    Verified,
    Revised,
    Curriculum,
    Scholarly,
    Published,
}

impl BookStatus {
    /// Every status, in the order the check constraint lists them.
    pub const ALL: [Self; 7] = [
        Self::Draft,
        Self::Transcribed,
        Self::Verified,
        Self::Revised,
        Self::Curriculum,
        Self::Scholarly,
        Self::Published,
    ];

    /// The status's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Draft => "مسودة",
            Self::Transcribed => "مفرّغ",
            Self::Verified => "موثّق",
            Self::Revised => "مراجع",
            Self::Curriculum => "منهجي",
            Self::Scholarly => "بحثي",
            Self::Published => "منشور",
        }
    }
}

/// A bibliographic work of the archive.
///
/// `serial_number` is assigned by the table's sequence and most editorial counters fall back
/// to database defaults, so they may be omitted when creating a book.
#[model]
pub struct Book {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub canonical_urn: Option<String>,
    pub title: String,
    pub subtitle: Option<String>,
    pub original_title: Option<String>,
    pub slug: String,
    pub isbn: Option<String>,
    pub author: Option<String>,
    pub author_death_hijri_year: Option<i32>,
    #[default]
    pub volumes_count: i32,
    #[default]
    pub pages_count: i32,
    #[default]
    pub status: BookStatus,
    #[default]
    pub is_restricted: bool,
    pub original_language_id: Option<Uuid>,
    pub translation_language_id: Option<Uuid>,
    pub ddc_number: Option<String>,
    pub lc_classification: Option<String>,
    #[column("abstract")]
    pub abstract_text: Option<String>,
    pub description: Option<String>,
    pub cover_path: Option<String>,
    pub file_path: Option<String>,
    #[default]
    pub license_type: String,
    #[default]
    pub copyright_status: String,
    #[default]
    pub metadata: serde_json::Value,
    pub created_by: Option<Uuid>,
    pub reviewed_by: Option<Uuid>,
    pub reviewed_at: Option<Timestamp>,
    #[default]
    pub is_featured: bool,
    #[default]
    pub views_count: i32,
    #[default]
    pub citations_count: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[morph_to_many(Authorable::authorable)]
    pub authors: MorphToMany<Author>,
    #[morph_to_many(Categorizable::entity)]
    pub categories: MorphToMany<Category>,
}

impl Book {
    /// Books that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Book::deleted_at.is_null()
    }

    /// A slug for `title` that no book, deleted or not, is using yet.
    pub async fn unique_slug(title: &str) -> laravel::Result<String> {
        let base = if title.slug().is_empty() {
            "book".to_owned()
        } else {
            title.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Book::query().filter(Book::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

/// The entity types the `authorables` join table can point at.
#[morph]
pub enum AuthorableEntity {
    Book(Book),
}

#[join_row(table = "authorables")]
pub struct Authorable {
    pub authorable: MorphKey<AuthorableEntity>,
}

/// The entity types the `categorizables` join table can point at.
#[morph]
pub enum CategorizableEntity {
    Book(Book),
}

#[join_row(table = "categorizables")]
pub struct Categorizable {
    pub entity: MorphKey<CategorizableEntity>,
}

#[factory(Book)]
pub struct BookFactory;

impl BookFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Book> {
        let title = fake.sentence();
        let slug = fake.unique().slug();

        create!(Book { title, slug })
    }

    pub fn titled(self, title: &str) -> Self {
        let title = title.to_owned();

        self.state(move |book, _| book.title(title.clone()))
    }
}
