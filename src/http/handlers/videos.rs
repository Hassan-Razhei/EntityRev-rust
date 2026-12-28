use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use laravel::validation::{Sometimes, ValidRequest, invalid};
use serde::Serialize;

use crate::http::handlers::options::{
    audio_options, author_options, book_options, category_options, series_options, status_options, video_options,
};
use crate::http::handlers::redirect_to_origin;
use crate::models::{Audio, Author, Book, Category, MediaStatus, Series, TranscriptionStatus, User, UserPolicy, Video};

#[laravel::query]
#[derive(Serialize)]
pub struct VideoFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
    pub status: Option<MediaStatus>,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filters): Query<VideoFilters>,
) -> laravel::Result<Page> {
    let mut query = Video::query().filter(Video::is_visible());
    if !user.can_view_restricted() {
        query = query.filter(Video::is_restricted.eq(false));
    }

    if !filters.q.is_empty() {
        query = query.filter(
            Video::title.contains(&filters.q)
                | Video::subtitle.contains(&filters.q)
                | Video::event_code.contains(&filters.q)
                | Video::speaker.contains(&filters.q)
                | Video::event_name.contains(&filters.q)
                | Video::description.contains(&filters.q),
        );
    }

    if let Some(status) = filters.status {
        query = query.filter(Video::status.eq(status));
    }

    let videos = query.order_by(Video::title).order_by(Video::id).paginate(12).await?;

    Ok(inertia::render(
        "Videos/Index",
        props! {
            videos,
            filters,
            statuses => status_options(MediaStatus::ALL, MediaStatus::label),
        },
    ))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render(
        "Videos/Create",
        props! {
            statuses => status_options(MediaStatus::ALL, MediaStatus::label),
            transcription_statuses => status_options(TranscriptionStatus::ALL, TranscriptionStatus::label),
            authors => author_options().await?,
            categories => category_options().await?,
            books => book_options(user.can_view_restricted()).await?,
            series => series_options().await?,
            audios => audio_options(user.can_view_restricted()).await?,
            base_videos => video_options(user.can_view_restricted()).await?,
        },
    ))
}

#[laravel::input(fills = Video)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewVideo {
    #[validate(required, max_length(500))]
    pub title: String,
    #[validate(max_length(500))]
    pub subtitle: Option<String>,
    #[validate(max_length(50))]
    pub event_code: Option<String>,
    #[serde(default)]
    pub status: MediaStatus,
    #[serde(default)]
    pub is_restricted: bool,
    #[serde(default = "lecture")]
    #[validate(max_length(50))]
    pub content_type: String,
    #[validate(max_length(255))]
    pub speaker: Option<String>,
    #[validate(exists(Series::id))]
    pub series_id: Option<Uuid>,
    #[validate(min_value(0))]
    pub season_number: Option<i32>,
    #[validate(min_value(0))]
    pub episode_number: Option<i32>,
    #[validate(max_length(255))]
    pub event_name: Option<String>,
    #[validate(date)]
    pub recording_date: Option<Date>,
    #[validate(min_value(1), max_value(1500))]
    pub recording_hijri_year: Option<i32>,
    #[validate(max_length(255))]
    pub recording_location: Option<String>,
    #[validate(max_length(100))]
    pub recording_city: Option<String>,
    #[validate(max_length(100))]
    pub recording_country: Option<String>,
    #[serde(default)]
    #[validate(min_value(0))]
    pub duration_ms: i64,
    #[validate(max_length(20))]
    pub resolution: Option<String>,
    #[validate(min_value(0))]
    pub width_pixels: Option<i32>,
    #[validate(min_value(0))]
    pub height_pixels: Option<i32>,
    #[serde(default = "mp4")]
    #[validate(max_length(20))]
    pub format: String,
    #[validate(max_length(50))]
    pub video_codec: Option<String>,
    #[validate(max_length(50))]
    pub audio_codec: Option<String>,
    #[validate(min_value(0))]
    pub bitrate: Option<i32>,
    #[validate(max_length(1000))]
    pub stream_url: Option<String>,
    #[validate(max_length(1000))]
    pub file_path: Option<String>,
    #[validate(max_length(1000))]
    pub cover_path: Option<String>,
    #[validate(max_length(1000))]
    pub thumbnail_path: Option<String>,
    #[validate(exists(Video::id))]
    pub base_video_id: Option<Uuid>,
    #[serde(default = "default_keep_priority")]
    #[validate(min_value(0), max_value(32767))]
    pub keep_priority: i16,
    #[validate(max_length(1000))]
    pub animated_preview_path: Option<String>,
    #[serde(default)]
    pub transcription_status: TranscriptionStatus,
    #[validate(exists(Audio::id))]
    pub audio_id: Option<Uuid>,
    #[validate(exists(Book::id))]
    pub book_id: Option<Uuid>,
    pub abstract_text: Option<String>,
    pub description: Option<String>,
    #[serde(default)]
    pub is_featured: bool,
    #[fill(skip)]
    #[serde(default)]
    #[validate(max_items(50), each(exists(Author::id)))]
    pub author_ids: Vec<Uuid>,
    #[fill(skip)]
    #[serde(default)]
    #[validate(max_items(50), each(exists(Category::id)))]
    pub category_ids: Vec<Uuid>,
}

pub async fn store(valid: ValidRequest<NewVideo>) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    let slug = Video::unique_slug(&input.title).await?;
    let video = create!(Video { slug, ..&input }).await?;

    video.authors().sync(&input.author_ids).await?;
    video.categories().sync(&input.category_ids).await?;

    Ok(redirect_to_origin(&request, redirect!(show, &video)).with("status", "تم إنشاء الفيديو بنجاح"))
}

pub async fn show(user: Authenticated<User>, mut video: Video) -> laravel::Result<Page> {
    ensure_visible(&video)?;
    if video.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذا التسجيل المرئي مقيّد الوصول.");
    }
    video
        .load((
            Video::authors,
            Video::categories.query(|categories| categories.filter(Category::is_visible())),
        ))
        .await?;
    video
        .load((
            Video::book.query(|book| book.filter(Book::is_visible())),
            Video::base_video.query(|base| base.filter(Video::is_visible())),
            Video::series.query(|series| series.filter(Series::is_visible())),
            Video::audio.query(|audio| audio.filter(Audio::is_visible())),
        ))
        .await?;

    Ok(inertia::render("Videos/Show", props! { video }))
}

pub async fn edit(user: Authenticated<User>, mut video: Video) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&video)?;
    if video.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذا التسجيل المرئي مقيّد الوصول.");
    }
    video.load((Video::authors, Video::categories)).await?;
    let base_videos: Vec<_> = video_options(user.can_view_restricted())
        .await?
        .into_iter()
        .filter(|option| option.id != video.id)
        .collect();

    Ok(inertia::render(
        "Videos/Edit",
        props! {
            video,
            statuses => status_options(MediaStatus::ALL, MediaStatus::label),
            transcription_statuses => status_options(TranscriptionStatus::ALL, TranscriptionStatus::label),
            authors => author_options().await?,
            categories => category_options().await?,
            books => book_options(user.can_view_restricted()).await?,
            series => series_options().await?,
            audios => audio_options(user.can_view_restricted()).await?,
            base_videos,
        },
    ))
}

#[laravel::input(fills = Video)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateVideo {
    #[validate(required, max_length(500))]
    pub title: Sometimes<String>,
    #[validate(max_length(500))]
    pub subtitle: Sometimes<Option<String>>,
    #[validate(max_length(50))]
    pub event_code: Sometimes<Option<String>>,
    pub status: Sometimes<MediaStatus>,
    pub is_restricted: Sometimes<bool>,
    #[validate(max_length(50))]
    pub content_type: Sometimes<String>,
    #[validate(max_length(255))]
    pub speaker: Sometimes<Option<String>>,
    #[validate(exists(Series::id))]
    pub series_id: Sometimes<Option<Uuid>>,
    #[validate(min_value(0))]
    pub season_number: Sometimes<Option<i32>>,
    #[validate(min_value(0))]
    pub episode_number: Sometimes<Option<i32>>,
    #[validate(max_length(255))]
    pub event_name: Sometimes<Option<String>>,
    #[validate(date)]
    pub recording_date: Sometimes<Option<Date>>,
    #[validate(min_value(1), max_value(1500))]
    pub recording_hijri_year: Sometimes<Option<i32>>,
    #[validate(max_length(255))]
    pub recording_location: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub recording_city: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub recording_country: Sometimes<Option<String>>,
    #[validate(min_value(0))]
    pub duration_ms: Sometimes<i64>,
    #[validate(max_length(20))]
    pub resolution: Sometimes<Option<String>>,
    #[validate(min_value(0))]
    pub width_pixels: Sometimes<Option<i32>>,
    #[validate(min_value(0))]
    pub height_pixels: Sometimes<Option<i32>>,
    #[validate(max_length(20))]
    pub format: Sometimes<String>,
    #[validate(max_length(50))]
    pub video_codec: Sometimes<Option<String>>,
    #[validate(max_length(50))]
    pub audio_codec: Sometimes<Option<String>>,
    #[validate(min_value(0))]
    pub bitrate: Sometimes<Option<i32>>,
    #[validate(max_length(1000))]
    pub stream_url: Sometimes<Option<String>>,
    #[validate(max_length(1000))]
    pub file_path: Sometimes<Option<String>>,
    #[validate(max_length(1000))]
    pub cover_path: Sometimes<Option<String>>,
    #[validate(max_length(1000))]
    pub thumbnail_path: Sometimes<Option<String>>,
    #[validate(exists(Video::id))]
    pub base_video_id: Sometimes<Option<Uuid>>,
    #[validate(min_value(0), max_value(32767))]
    pub keep_priority: Sometimes<i16>,
    #[validate(max_length(1000))]
    pub animated_preview_path: Sometimes<Option<String>>,
    pub transcription_status: Sometimes<TranscriptionStatus>,
    #[validate(exists(Audio::id))]
    pub audio_id: Sometimes<Option<Uuid>>,
    #[validate(exists(Book::id))]
    pub book_id: Sometimes<Option<Uuid>>,
    pub abstract_text: Sometimes<Option<String>>,
    pub description: Sometimes<Option<String>>,
    pub is_featured: Sometimes<bool>,
    #[fill(skip)]
    #[validate(max_items(50), each(exists(Author::id)))]
    pub author_ids: Sometimes<Vec<Uuid>>,
    #[fill(skip)]
    #[validate(max_items(50), each(exists(Category::id)))]
    pub category_ids: Sometimes<Vec<Uuid>>,
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut video: Video,
    valid: ValidRequest<UpdateVideo>,
) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    ensure_visible(&video)?;
    if video.is_restricted && !user.can_view_restricted() {
        laravel::abort!(403, "هذا التسجيل المرئي مقيّد الوصول.");
    }

    if let Some(Some(base_video_id)) = input.base_video_id.present()
        && *base_video_id == video.id
    {
        invalid!(base_video_id => "لا يمكن أن يكون التسجيل الأصلي هو نفسه.");
    }

    update!(video { ..&input }).await?;

    if let Some(author_ids) = input.author_ids.present() {
        video.authors().sync(author_ids).await?;
    }
    if let Some(category_ids) = input.category_ids.present() {
        video.categories().sync(category_ids).await?;
    }

    Ok(redirect_to_origin(&request, redirect!(show, &video)).with("status", "تم تحديث الفيديو بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut video: Video, request: Request) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&video)?;

    update!(video {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(index)).with("status", "تم حذف الفيديو بنجاح"))
}

pub async fn restore(user: Authenticated<User>, mut video: Video, request: Request) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;

    update!(video {
        deleted_at: None::<Timestamp>
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(index)).with("status", "تمت استعادة الفيديو بنجاح"))
}

fn ensure_visible(video: &Video) -> laravel::Result<()> {
    if video.deleted_at.is_some() {
        laravel::abort!(404, "الفيديو غير موجود.");
    }

    Ok(())
}

fn lecture() -> String {
    "lecture".to_owned()
}

fn mp4() -> String {
    "mp4".to_owned()
}

fn default_keep_priority() -> i16 {
    1
}
