use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, IntoCreate, MorphToMany, create, factory, model};
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::time::civil::Date;

use crate::models::media::{MediaStatus, TranscriptionStatus};
use crate::models::relations::{Authorable, Bookable, Categorizable, Tagging};
use crate::models::{Author, Book, Booker, Category, Series, Tag};

/// A recorded audio item of the archive.
///
/// `serial_number` is assigned by the table's sequence and the media counters fall back to
/// database defaults, so they may be omitted when creating a recording.
#[model(table = "audios")]
pub struct Audio {
    pub id: Uuid,
    #[default]
    pub serial_number: i64,
    pub canonical_urn: Option<String>,
    pub title: String,
    pub subtitle: Option<String>,
    pub slug: String,
    pub event_code: Option<String>,
    pub copy_symbol: Option<String>,
    #[default]
    pub status: MediaStatus,
    #[default]
    pub is_restricted: bool,
    #[default]
    pub content_type: String,
    pub speaker: Option<String>,
    pub series_id: Option<Uuid>,
    pub episode_number: Option<i32>,
    pub event_name: Option<String>,
    pub recording_date: Option<Date>,
    pub recording_hijri_year: Option<i32>,
    pub recording_location: Option<String>,
    pub recording_city: Option<String>,
    pub recording_country: Option<String>,
    #[default]
    pub duration_ms: i64,
    pub file_path: Option<String>,
    pub cover_path: Option<String>,
    pub stream_url: Option<String>,
    pub external_id: Option<String>,
    #[default]
    pub file_size_bytes: i64,
    #[default]
    pub format: String,
    pub bitrate: Option<i32>,
    pub sample_rate: Option<i32>,
    #[default]
    pub channels: String,
    pub file_checksum: Option<String>,
    pub waveform_data: Option<serde_json::Value>,
    #[default]
    pub transcription_status: TranscriptionStatus,
    pub transcriber_id: Option<Uuid>,
    pub transcription_completed_at: Option<Timestamp>,
    #[default]
    pub segments_count: i32,
    pub book_id: Option<Uuid>,
    pub language_id: Option<Uuid>,
    #[column("abstract")]
    pub abstract_text: Option<String>,
    pub description: Option<String>,
    #[default]
    pub metadata: serde_json::Value,
    #[default]
    pub license_type: String,
    #[default]
    pub copyright_status: String,
    pub created_by: Option<Uuid>,
    #[default]
    pub is_featured: bool,
    #[default]
    pub views_count: i32,
    #[default]
    pub plays_count: i32,
    #[default]
    pub downloads_count: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    pub deleted_at: Option<Timestamp>,
    pub base_audio_id: Option<Uuid>,
    #[default]
    pub keep_priority: i16,
    pub file_last_modified_at: Option<Timestamp>,
    pub folder: Option<String>,

    #[belongs_to]
    pub book: BelongsTo<Option<Book>>,
    #[belongs_to]
    pub base_audio: BelongsTo<Option<Audio>>,
    #[belongs_to]
    pub series: BelongsTo<Option<Series>>,
    #[morph_to_many(Authorable::authorable)]
    pub authors: MorphToMany<Author>,
    #[morph_to_many(Categorizable::entity)]
    pub categories: MorphToMany<Category>,
    #[morph_to_many(Tagging::entity)]
    pub tags: MorphToMany<Tag>,
    #[morph_to_many(Bookable::bookable)]
    pub bookers: MorphToMany<Booker, Bookable>,
}

impl Audio {
    /// Audio recordings that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Audio::deleted_at.is_null()
    }

    /// A slug for `title` that no recording, deleted or not, is using yet.
    pub async fn unique_slug(title: &str) -> laravel::Result<String> {
        let base = if title.slug().is_empty() {
            "audio".to_owned()
        } else {
            title.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Audio::query().filter(Audio::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Audio)]
pub struct AudioFactory;

impl AudioFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Audio> {
        let title = fake.sentence();
        let slug = fake.unique().slug();
        let event_code = format!("AU-{:04}", fake.number(1..=9_999_u32));
        let speaker = fake.name();
        let duration_ms = fake.number(180_000_i64..=3_600_000);
        let format = fake.pick(&["mp3", "wav", "aac"]).to_string();
        let bitrate = *fake.pick(&[128_i32, 192, 320]);
        let sample_rate = *fake.pick(&[44_100_i32, 48_000]);

        create!(Audio {
            title,
            slug,
            event_code: Some(event_code),
            speaker: Some(speaker),
            duration_ms,
            format,
            bitrate: Some(bitrate),
            sample_rate: Some(sample_rate),
            file_size_bytes: duration_ms * 16,
        })
    }

    pub fn titled(self, title: &str) -> Self {
        let title = title.to_owned();

        self.state(move |audio, _| audio.title(title.clone()))
    }

    pub fn with_status(self, status: MediaStatus) -> Self {
        self.state(move |audio, _| audio.status(status))
    }

    pub fn based_on(self, base: &Audio) -> Self {
        let base_audio_id = base.id;

        self.state(move |audio, _| audio.base_audio_id(Some(base_audio_id)))
    }

    pub fn with_keep_priority(self, keep_priority: i16) -> Self {
        self.state(move |audio, _| audio.keep_priority(keep_priority))
    }

    pub fn with_source(self, folder: &str, modified_at: Timestamp) -> Self {
        let folder = folder.to_owned();

        self.state(move |audio, _| {
            audio
                .folder(Some(folder.clone()))
                .file_last_modified_at(Some(modified_at))
        })
    }

    pub fn with_copy_symbol(self, symbol: &str) -> Self {
        let symbol = symbol.to_owned();

        self.state(move |audio, _| audio.copy_symbol(Some(symbol.clone())))
    }
}
