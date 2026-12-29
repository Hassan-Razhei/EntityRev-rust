use laravel::str::Uuid;
use serde::Serialize;

use crate::actions::studio::editor::StudioEntity;
use crate::models::{Audio, Video};

/// One recording of the same event, used by the player's copy-symbol switcher.
#[derive(Serialize)]
pub struct EventRecording {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub subtitle: Option<String>,
    pub copy_symbol: Option<String>,
    pub stream_url: Option<String>,
    pub file_path: Option<String>,
    pub cover_path: Option<String>,
    pub duration_ms: i64,
    pub format: String,
    pub channels: Option<String>,
    pub sample_rate: Option<i32>,
}

pub async fn event_recordings_for_entity(
    entity: &StudioEntity,
    can_view_restricted: bool,
) -> laravel::Result<Vec<EventRecording>> {
    match entity {
        StudioEntity::Audio(audio) => event_recordings_for_audio(audio, can_view_restricted).await,
        StudioEntity::Video(video) => event_recordings_for_video(video, can_view_restricted).await,
        StudioEntity::Book(_) | StudioEntity::Manuscript(_) => Ok(Vec::new()),
    }
}

pub async fn event_recordings_for_audio(
    audio: &Audio,
    can_view_restricted: bool,
) -> laravel::Result<Vec<EventRecording>> {
    let Some(event_code) = audio
        .event_code
        .as_deref()
        .map(str::trim)
        .filter(|code| !code.is_empty())
    else {
        return Ok(Vec::new());
    };

    let mut query = Audio::query().filter(Audio::is_visible() & Audio::event_code.eq(event_code));
    if !can_view_restricted {
        query = query.filter(Audio::is_restricted.eq(false));
    }
    let audios = query.order_by(Audio::copy_symbol).order_by(Audio::id).get().await?;

    Ok(audios
        .into_iter()
        .map(|audio| EventRecording {
            id: audio.id,
            slug: audio.slug,
            title: audio.title,
            subtitle: audio.subtitle,
            copy_symbol: audio.copy_symbol,
            stream_url: audio.stream_url,
            file_path: audio.file_path,
            cover_path: audio.cover_path,
            duration_ms: audio.duration_ms,
            format: audio.format,
            channels: Some(audio.channels),
            sample_rate: audio.sample_rate,
        })
        .collect())
}

pub async fn event_recordings_for_video(
    video: &Video,
    can_view_restricted: bool,
) -> laravel::Result<Vec<EventRecording>> {
    let Some(event_code) = video
        .event_code
        .as_deref()
        .map(str::trim)
        .filter(|code| !code.is_empty())
    else {
        return Ok(Vec::new());
    };

    let mut query = Video::query().filter(Video::is_visible() & Video::event_code.eq(event_code));
    if !can_view_restricted {
        query = query.filter(Video::is_restricted.eq(false));
    }
    let videos = query.order_by(Video::copy_symbol).order_by(Video::id).get().await?;

    Ok(videos
        .into_iter()
        .map(|video| EventRecording {
            id: video.id,
            slug: video.slug,
            title: video.title,
            subtitle: video.subtitle,
            copy_symbol: video.copy_symbol,
            stream_url: video.stream_url,
            file_path: video.file_path,
            cover_path: video.cover_path.or(video.thumbnail_path),
            duration_ms: video.duration_ms,
            format: video.format,
            channels: None,
            sample_rate: None,
        })
        .collect())
}
