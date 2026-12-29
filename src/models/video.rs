use laravel::db::Condition;
use laravel::model::{BelongsTo, Faker, IntoCreate, MorphToMany, create, factory, model};
use laravel::numeric::Decimal;
use laravel::prelude::Str;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::time::civil::Date;

use crate::models::media::{MediaStatus, TranscriptionStatus};
use crate::models::relations::{Authorable, Bookable, Categorizable, Tagging};
use crate::models::{Audio, Author, Book, Booker, Category, Series, Tag};

/// A recorded video item of the archive.
///
/// `serial_number` is assigned by the table's sequence and the media counters fall back to
/// database defaults, so they may be omitted when creating a video.
#[model]
pub struct Video {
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
    pub season_number: Option<i32>,
    pub episode_number: Option<i32>,
    pub event_name: Option<String>,
    pub recording_date: Option<Date>,
    pub recording_hijri_year: Option<i32>,
    pub recording_location: Option<String>,
    pub recording_city: Option<String>,
    pub recording_country: Option<String>,
    #[default]
    pub duration_ms: i64,
    pub resolution: Option<String>,
    pub width_pixels: Option<i32>,
    pub height_pixels: Option<i32>,
    pub frame_rate: Option<Decimal>,
    #[default]
    pub format: String,
    pub video_codec: Option<String>,
    pub audio_codec: Option<String>,
    pub bitrate: Option<i32>,
    #[default]
    pub file_size_bytes: i64,
    pub file_checksum: Option<String>,
    pub stream_url: Option<String>,
    pub external_id: Option<String>,
    pub file_path: Option<String>,
    pub cover_path: Option<String>,
    pub thumbnail_path: Option<String>,
    #[default]
    pub scenes_count: i32,
    #[default]
    pub slides_count: i32,
    #[default]
    pub segments_count: i32,
    #[default]
    pub transcription_status: TranscriptionStatus,
    pub transcriber_id: Option<Uuid>,
    pub transcription_completed_at: Option<Timestamp>,
    pub audio_id: Option<Uuid>,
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
    pub base_video_id: Option<Uuid>,
    #[default]
    pub keep_priority: i16,
    pub file_last_modified_at: Option<Timestamp>,
    pub folder: Option<String>,
    pub animated_preview_path: Option<String>,

    #[belongs_to]
    pub audio: BelongsTo<Option<Audio>>,
    #[belongs_to]
    pub base_video: BelongsTo<Option<Video>>,
    #[belongs_to]
    pub book: BelongsTo<Option<Book>>,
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

impl Video {
    /// Videos that haven't been soft-deleted.
    pub fn is_visible() -> Condition {
        Video::deleted_at.is_null()
    }

    /// A slug for `title` that no video, deleted or not, is using yet.
    pub async fn unique_slug(title: &str) -> laravel::Result<String> {
        let base = if title.slug().is_empty() {
            "video".to_owned()
        } else {
            title.slug()
        };

        let mut slug = base.clone();
        let mut suffix = 1;

        while Video::query().filter(Video::slug.eq(&slug)).exists().await? {
            slug = format!("{base}-{suffix}");
            suffix += 1;
        }

        Ok(slug)
    }
}

#[factory(Video)]
pub struct VideoFactory;

impl VideoFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Video> {
        let title = fake.sentence();
        let slug = fake.unique().slug();
        let event_code = format!("VD-{:04}", fake.number(1..=9_999_u32));
        let speaker = fake.name();
        let duration_ms = fake.number(60_000_i64..=7_200_000);
        let format = fake.pick(&["mp4", "mkv", "webm"]).to_string();
        let bitrate = *fake.pick(&[1_500_i32, 3_000, 6_000]);

        create!(Video {
            title,
            slug,
            event_code: Some(event_code),
            speaker: Some(speaker),
            duration_ms,
            format,
            bitrate: Some(bitrate),
            file_size_bytes: duration_ms * 500,
        })
    }

    pub fn titled(self, title: &str) -> Self {
        let title = title.to_owned();

        self.state(move |video, _| video.title(title.clone()))
    }

    pub fn with_status(self, status: MediaStatus) -> Self {
        self.state(move |video, _| video.status(status))
    }

    pub fn based_on(self, base: &Video) -> Self {
        let base_video_id = base.id;

        self.state(move |video, _| video.base_video_id(Some(base_video_id)))
    }

    pub fn with_keep_priority(self, keep_priority: i16) -> Self {
        self.state(move |video, _| video.keep_priority(keep_priority))
    }

    pub fn with_source(self, folder: &str, modified_at: Timestamp) -> Self {
        let folder = folder.to_owned();

        self.state(move |video, _| {
            video
                .folder(Some(folder.clone()))
                .file_last_modified_at(Some(modified_at))
        })
    }

    pub fn with_animated_preview(self, path: &str) -> Self {
        let path = path.to_owned();

        self.state(move |video, _| video.animated_preview_path(Some(path.clone())))
    }

    pub fn with_copy_symbol(self, symbol: &str) -> Self {
        let symbol = symbol.to_owned();

        self.state(move |video, _| video.copy_symbol(Some(symbol.clone())))
    }
}
