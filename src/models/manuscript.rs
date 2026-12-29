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
    pub work_code: Option<String>,
    pub copy_symbol: Option<String>,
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
        let original_title = fake.sentence();
        let work_code = format!("MS-{:04}-ZZ", fake.number(1..=9_999_u32));
        let catalog_number = format!("{:03}/{:04}", fake.number(1..=999_u32), fake.number(1..=9_999_u32));
        let parts = fake.number(1..=8_u32).to_string();
        let copy_date = format!("{} هـ", fake.number(700..=1_400_u32));
        let copy_hijri_year = fake.number(700..=1_400_i32);
        let century = fake.number(2..=14_i32);
        let script_type = fake.pick(&["نسخ", "كوفي", "ديواني", "رقعة", "ثلث"]).to_string();
        let material_type = fake.pick(&["ورق", "رق", "كاغد"]).to_string();
        let folios_count = fake.number(10..=300_i32);
        let pages_count = fake.number(20..=600_i32);
        let quires_count = fake.number(2..=30_i32);
        let lines_per_page = fake.number(15..=31_i32);
        let width_cm = fake.decimal(10..=30, 2);
        let height_cm = fake.decimal(15..=45, 2);
        let binding_type = fake.pick(&["جلد", "مجلد", "بدون"]).to_string();
        let physical_condition = fake.pick(&["جيدة", "متوسطة", "رديئة"]).to_string();
        let scribe = fake.name();
        let repository = fake.city();
        let shelf_mark = format!("{:02}/{}", fake.number(1..=99_u32), fake.word());
        let collection_name = fake.sentence();
        let country = fake.country();
        let city = fake.city();

        create!(Manuscript {
            title,
            slug,
            original_title: Some(original_title),
            work_code: Some(work_code),
            catalog_number: Some(catalog_number),
            parts: Some(parts),
            is_autograph: fake.boolean(15),
            scribe: Some(scribe),
            copy_date: Some(copy_date),
            copy_hijri_year: Some(copy_hijri_year),
            century: Some(century),
            script_type: Some(script_type),
            material_type: Some(material_type),
            folios_count: Some(folios_count),
            pages_count,
            quires_count: Some(quires_count),
            lines_per_page: Some(lines_per_page),
            width_cm: Some(width_cm),
            height_cm: Some(height_cm),
            binding_type: Some(binding_type),
            physical_condition: Some(physical_condition),
            repository: Some(repository),
            shelf_mark: Some(shelf_mark),
            collection_name: Some(collection_name),
            country: Some(country),
            city: Some(city),
        })
    }

    pub fn titled(self, title: &str) -> Self {
        let title = title.to_owned();

        self.state(move |manuscript, _| manuscript.title(title.clone()))
    }

    pub fn with_status(self, status: ManuscriptStatus) -> Self {
        self.state(move |manuscript, _| manuscript.status(status))
    }

    pub fn with_copy_symbol(self, symbol: &str) -> Self {
        let symbol = symbol.to_owned();

        self.state(move |manuscript, _| manuscript.copy_symbol(Some(symbol.clone())))
    }
}
