use laravel::Enum;
use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, IntoCreate, MorphTo, MorphType, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::relations::VersionableEntity;
use crate::models::{Book, Language, Publisher, Shelf};

/// Where a stored edition stands in the OCR pipeline, matching the table's check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum OcrStatus {
    #[default]
    None,
    InProgress,
    Completed,
    Verified,
}

impl OcrStatus {
    /// Every status, in the order the check constraint lists them.
    pub const ALL: [Self; 4] = [Self::None, Self::InProgress, Self::Completed, Self::Verified];

    /// The status's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::None => "لم يبدأ",
            Self::InProgress => "قيد المعالجة",
            Self::Completed => "مكتمل",
            Self::Verified => "موثّق",
        }
    }
}

/// One stored edition of a book, manuscript, audio or video, with its publication data.
#[model]
pub struct Version {
    pub id: Uuid,
    pub canonical_urn: Option<String>,
    pub versionable_type: MorphType<VersionableEntity>,
    pub versionable_id: Uuid,
    pub title: Option<String>,
    #[default]
    pub edition_number: i32,
    pub edition_hijri_year: Option<i32>,
    pub edition_gregorian_year: Option<i32>,
    #[default]
    pub is_default: bool,
    pub publisher_id: Option<Uuid>,
    pub language_id: Option<Uuid>,
    pub shelf_id: Option<Uuid>,
    pub investigator_name: Option<String>,
    pub file_path: Option<String>,
    pub cover_path: Option<String>,
    #[default]
    pub format: String,
    #[default]
    pub file_size_bytes: i64,
    pub checksum_sha256: Option<String>,
    pub isbn: Option<String>,
    pub pages_count: Option<i32>,
    #[default]
    pub volumes_count: i32,
    #[default]
    pub ocr_status: OcrStatus,
    #[default]
    pub metadata: serde_json::Value,
    #[default]
    pub edition_type: String,
    pub publication_place: Option<String>,
    pub barcode: Option<String>,
    pub call_number: Option<String>,
    #[default]
    pub copies_count: i32,
    pub notes: Option<String>,
    pub created_by: Option<Uuid>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[morph_to]
    pub versionable: MorphTo<VersionableEntity>,
    #[belongs_to]
    pub publisher: BelongsTo<Option<Publisher>>,
    #[belongs_to]
    pub language: BelongsTo<Option<Language>>,
    #[belongs_to]
    pub shelf: BelongsTo<Option<Shelf>>,
}

impl Version {
    /// Versions that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Version::deleted_at.is_null()
    }
}

#[factory(Version)]
pub struct VersionFactory;

impl VersionFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Version> {
        let title = fake.sentence();
        let edition_number = fake.number(1..=5_i32);
        let file_size_bytes = fake.number(1_024_000_i64..=52_428_800);

        create!(Version {
            title: Some(title),
            versionable_type: MorphType::of::<Book>(),
            versionable_id: fake.uuid(),
            edition_number,
            publisher: Publisher::factory(),
            format: "pdf".to_owned(),
            file_size_bytes,
        })
    }

    pub fn titled(self, title: &str) -> Self {
        let title = title.to_owned();

        self.state(move |version, _| version.title(Some(title.clone())))
    }

    pub fn of_book(self, book: &Book) -> Self {
        let id = book.id;

        self.state(move |version, _| version.versionable_type(MorphType::of::<Book>()).versionable_id(id))
    }

    pub fn published_by(self, publisher: &Publisher) -> Self {
        let publisher = publisher.clone();

        self.state(move |version, _| version.publisher(&publisher))
    }

    pub fn in_language(self, language: &Language) -> Self {
        let language_id = language.id;

        self.state(move |version, _| version.language_id(Some(language_id)))
    }

    pub fn stored_on(self, shelf: &Shelf) -> Self {
        let shelf_id = shelf.id;

        self.state(move |version, _| version.shelf_id(Some(shelf_id)))
    }

    pub fn with_edition(self, edition_number: i32) -> Self {
        self.state(move |version, _| version.edition_number(edition_number))
    }

    pub fn with_format(self, format: &str) -> Self {
        let format = format.to_owned();

        self.state(move |version, _| version.format(format.clone()))
    }

    pub fn with_file_size(self, file_size_bytes: i64) -> Self {
        self.state(move |version, _| version.file_size_bytes(file_size_bytes))
    }
}
