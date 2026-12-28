use std::path::{Path, PathBuf};

use laravel::config::Section;
use laravel::http::File;
use laravel::prelude::*;

use crate::config::media::Media;
use crate::models::User;

const AUDIO_EXTENSIONS: &[&str] = &["mp3", "wav", "m4a", "aac", "ogg", "oga", "flac", "opus", "weba"];
const VIDEO_EXTENSIONS: &[&str] = &["mp4", "mov", "avi", "webm", "mkv", "m4v", "ogv"];
const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "gif", "webp", "bmp", "avif", "pdf"];

/// Serve an audio file from the media root, with range support for seeking.
pub async fn audio(media: Section<Media>, Params(path): Params<String>, request: Request) -> laravel::Result<File> {
    stream(&request, &media.root, &path, AUDIO_EXTENSIONS, "imports/", "audio/mpeg").await
}

/// Serve a video file from the media root, with range support for seeking.
pub async fn video(media: Section<Media>, Params(path): Params<String>, request: Request) -> laravel::Result<File> {
    stream(&request, &media.root, &path, VIDEO_EXTENSIONS, "videos/", "video/mp4").await
}

/// Serve a manuscript page or cover image from the media root.
pub async fn image(media: Section<Media>, Params(path): Params<String>, request: Request) -> laravel::Result<File> {
    stream(&request, &media.root, &path, IMAGE_EXTENSIONS, "images/", "image/jpeg").await
}

/// Resolve `path` inside the media root and serve it.
///
/// Paths come from the URL, so the same guards as the PHP app apply: the path may not climb out
/// of the media root (even through a symlink), and a missing file is retried under the media
/// type's directory before giving up.
async fn stream(
    request: &Request,
    root: &str,
    path: &str,
    allowed_extensions: &[&str],
    fallback_prefix: &str,
    default_mime: &str,
) -> laravel::Result<File> {
    let relative = path.replace('\\', "/");
    if !is_safe_relative(&relative) {
        laravel::abort!(404);
    }

    if let Some(extension) = Path::new(&relative).extension().and_then(|value| value.to_str()) {
        let extension = extension.to_ascii_lowercase();
        if !allowed_extensions.contains(&extension.as_str()) {
            laravel::abort!(404);
        }
    }

    let prefixed = format!("{fallback_prefix}{relative}");
    if restricted_media_path(&relative, &prefixed).await? {
        let user: Option<User> = request.user().await?;

        if !user.is_some_and(|user| user.is_active && user.role.can_view_restricted()) {
            laravel::abort!(404);
        }
    }

    let root = media_root(root);
    let Ok(root) = tokio::fs::canonicalize(&root).await else {
        laravel::abort!(404);
    };

    let mut candidate = root.join(&relative);
    if !is_file(&candidate).await && !relative.starts_with(fallback_prefix) {
        candidate = root.join(&prefixed);
    }

    let Ok(file) = tokio::fs::canonicalize(&candidate).await else {
        laravel::abort!(404);
    };
    if !file.starts_with(&root) || !is_file(&file).await {
        laravel::abort!(404);
    }

    let response = File::new(file.as_path()).with_header("cache-control", "private, max-age=3600");

    Ok(if file.extension().is_some() {
        response
    } else {
        response.content_type(default_mime)
    })
}

/// Whether a path belongs to a restricted entity, including manuscript page images.
async fn restricted_media_path(path: &str, prefixed: &str) -> laravel::Result<bool> {
    let restricted: Option<bool> = laravel::db::query!(
        r#"SELECT EXISTS (
                SELECT 1 FROM books
                WHERE deleted_at IS NULL AND is_restricted = true
                  AND (cover_path = {path} OR cover_path = {prefixed} OR file_path = {path} OR file_path = {prefixed})
            ) OR EXISTS (
                SELECT 1 FROM manuscripts
                WHERE deleted_at IS NULL AND is_restricted = true
                  AND (cover_path = {path} OR cover_path = {prefixed} OR file_path = {path} OR file_path = {prefixed})
            ) OR EXISTS (
                SELECT 1 FROM audios
                WHERE deleted_at IS NULL AND is_restricted = true
                  AND (cover_path = {path} OR cover_path = {prefixed} OR file_path = {path} OR file_path = {prefixed})
            ) OR EXISTS (
                SELECT 1 FROM videos
                WHERE deleted_at IS NULL AND is_restricted = true
                  AND (cover_path = {path} OR cover_path = {prefixed} OR file_path = {path} OR file_path = {prefixed}
                       OR thumbnail_path = {path} OR thumbnail_path = {prefixed}
                       OR animated_preview_path = {path} OR animated_preview_path = {prefixed})
            ) OR EXISTS (
                SELECT 1
                FROM content_nodes node
                JOIN manuscripts manuscript ON manuscript.id = node.entity_id
                WHERE node.entity_type = 'manuscript'
                  AND node.deleted_at IS NULL
                  AND manuscript.deleted_at IS NULL
                  AND manuscript.is_restricted = true
                  AND (node.metadata->>'image_url' = {path} OR node.metadata->>'image_url' = {prefixed})
            ) AS restricted"#
    )
    .scalar()
    .await?;

    Ok(restricted.unwrap_or(false))
}

/// The media root, resolved against the application base path when it's relative.
fn media_root(root: &str) -> PathBuf {
    let root = PathBuf::from(root);

    if root.is_absolute() {
        root
    } else {
        laravel::config().app.base_path.join(root)
    }
}

/// Whether `path` stays inside its root: no empty path, no absolute path, no NUL byte, and no
/// `..` segment.
fn is_safe_relative(path: &str) -> bool {
    !path.is_empty() && !path.starts_with('/') && !path.contains('\0') && path.split('/').all(|segment| segment != "..")
}

async fn is_file(path: &Path) -> bool {
    tokio::fs::metadata(path).await.is_ok_and(|metadata| metadata.is_file())
}

#[cfg(test)]
mod tests {
    use super::is_safe_relative;

    #[test]
    fn nested_paths_are_allowed() {
        assert!(is_safe_relative("media/audio/one.mp3"));
        assert!(is_safe_relative("one.mp3"));
    }

    #[test]
    fn paths_that_could_escape_the_root_are_rejected() {
        assert!(!is_safe_relative(""));
        assert!(!is_safe_relative("/etc/passwd"));
        assert!(!is_safe_relative("../secret"));
        assert!(!is_safe_relative("media/../../secret"));
        assert!(!is_safe_relative("media/.."));
        assert!(!is_safe_relative("media/\0/one.mp3"));
    }
}
