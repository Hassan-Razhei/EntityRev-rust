use laravel::Enum;
use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, IntoCreate, MorphMany, MorphToMany, create, factory, model};
use laravel::numeric::Decimal;
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::relations::{Authorable, Bookable, Categorizable, Tagging};
use crate::models::{Author, Book, Booker, Category, Tag, Version};

/// The editorial status of a manuscript, matching the table's check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ManuscriptStatus {
    #[default]
    Draft,
    Typeset,
    Collated,
    Edited,
    Published,
}

impl ManuscriptStatus {
    /// Every status, in the order the check constraint lists them.
    pub const ALL: [Self; 5] = [
        Self::Draft,
        Self::Typeset,
        Self::Collated,
        Self::Edited,
        Self::Published,
    ];

    /// The status's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Draft => "مسودة",
            Self::Typeset => "مصفوف",
            Self::Collated => "مقابل",
            Self::Edited => "محقق",
            Self::Published => "منشور",
        }
    }
}

/// How complete a manuscript copy is, matching the table's check constraint.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum CompletenessStatus {
    #[default]
    Complete,
    Fragment,
    IncompleteBeginning,
    IncompleteEnd,
    Mutilated,
}

impl CompletenessStatus {
    /// Every status, in the order the check constraint lists them.
    pub const ALL: [Self; 5] = [
        Self::Complete,
        Self::Fragment,
        Self::IncompleteBeginning,
        Self::IncompleteEnd,
        Self::Mutilated,
    ];

    /// The status's official Arabic name.
    pub const fn label(self) -> &'static str {
        match self {
            Self::Complete => "كاملة",
            Self::Fragment => "شذرة",
            Self::IncompleteBeginning => "ناقصة البداية",
            Self::IncompleteEnd => "ناقصة النهاية",
            Self::Mutilated => "ممزقة",
        }
    }
}

/// A handwritten copy of a work, with its codicological description.
///
/// `serial_number` is assigned by the table's sequence and most counters fall back to database
/// defaults, so they may be omitted when creating a manuscript.
#[model]
pub struct Manuscript {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub canonical_urn: Option<String>,
    pub title: String,
    pub original_title: Option<String>,
    pub slug: String,
    #[default]
    pub status: ManuscriptStatus,
    #[default]
    pub is_restricted: bool,
    pub code: Option<String>,
    pub catalog_number: Option<String>,
    pub parts: Option<String>,
    pub book_id: Option<Uuid>,
    pub base_manuscript_id: Option<Uuid>,
    #[default]
    pub is_composite: bool,
    pub composite_order: Option<i32>,
    pub composite_parent_id: Option<Uuid>,
    #[default]
    pub is_autograph: bool,
    #[default]
    pub completeness_status: CompletenessStatus,
    pub scribe: Option<String>,
    pub copy_date: Option<String>,
    pub copy_hijri_year: Option<i32>,
    pub copy_gregorian_year: Option<i32>,
    pub century: Option<i32>,
    pub script_type: Option<String>,
    pub material_type: Option<String>,
    pub folios_count: Option<i32>,
    #[default]
    pub pages_count: i32,
    pub quires_count: Option<i32>,
    pub lines_per_page: Option<i32>,
    pub width_cm: Option<Decimal>,
    pub height_cm: Option<Decimal>,
    pub binding_type: Option<String>,
    pub physical_condition: Option<String>,
    #[default]
    pub has_tashkeel: bool,
    #[default]
    pub has_gold_illumination: bool,
    #[default]
    pub has_marginalia: bool,
    pub incipit: Option<String>,
    pub explicit: Option<String>,
    pub colophon: Option<String>,
    pub inscriptions: Option<String>,
    pub repository: Option<String>,
    pub shelf_mark: Option<String>,
    pub collection_name: Option<String>,
    pub country: Option<String>,
    pub city: Option<String>,
    pub iiif_manifest_url: Option<String>,
    pub cover_path: Option<String>,
    pub file_path: Option<String>,
    #[default]
    pub images_count: i32,
    #[default]
    pub codicological_records: serde_json::Value,
    #[default]
    pub metadata: serde_json::Value,
    pub language_id: Option<Uuid>,
    pub description: Option<String>,
    pub notes: Option<String>,
    pub created_by: Option<Uuid>,
    pub collated_by: Option<Uuid>,
    #[default]
    pub is_verified: bool,
    #[default]
    pub views_count: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,

    #[belongs_to]
    pub book: BelongsTo<Option<Book>>,
    #[morph_to_many(Authorable::authorable)]
    pub authors: MorphToMany<Author>,
    #[morph_to_many(Categorizable::entity)]
    pub categories: MorphToMany<Category>,
    #[morph_to_many(Tagging::entity)]
    pub tags: MorphToMany<Tag>,
    #[morph_to_many(Bookable::bookable)]
    pub bookers: MorphToMany<Booker, Bookable>,
    #[morph_many(Version::versionable)]
    pub versions: MorphMany<Version>,
}

impl Manuscript {
    /// Manuscripts that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Manuscript::deleted_at.is_null()
    }

    /// A slug for `title` that no manuscript, deleted or not, is using yet.
    pub async fn unique_slug(title: &str) -> laravel::Result<String> {
        let base = if title.slug().is_empty() {
            "manuscript".to_owned()
        } else {
            title.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Manuscript::query().filter(Manuscript::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Manuscript)]
pub struct ManuscriptFactory;

impl ManuscriptFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Manuscript> {
        let title = fake.sentence();
        let slug = fake.unique().slug();

        create!(Manuscript { title, slug })
    }

    pub fn titled(self, title: &str) -> Self {
        let title = title.to_owned();

        self.state(move |manuscript, _| manuscript.title(title.clone()))
    }

    pub fn with_status(self, status: ManuscriptStatus) -> Self {
        self.state(move |manuscript, _| manuscript.status(status))
    }
}
