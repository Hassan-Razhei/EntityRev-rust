use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

use app::config::media::Media;
use app::models::{Audio, ContentNode, Manuscript, StudioEntityType, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

fn media_app() -> Application {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let root = std::env::temp_dir().join(format!(
        "entityrev-media-tests-{}-{}",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    let _ = std::fs::remove_dir_all(&root);
    std::fs::create_dir_all(&root).expect("the media root is writable");

    app::testing::configure()
        .with_env("MEDIA_ROOT", root.to_string_lossy().into_owned())
        .create()
}

fn media_root(app: &Application) -> PathBuf {
    PathBuf::from(&app.config().section::<Media>().root)
}

/// Write `relative` with `contents` under the test's media root.
fn fixture(root: &Path, relative: &str, contents: &[u8]) -> PathBuf {
    let path = root.join(relative);
    std::fs::create_dir_all(path.parent().expect("the fixture has a directory")).expect("the media root is writable");
    std::fs::write(&path, contents).expect("the fixture is written");

    path
}

#[laravel::test(app = media_app)]
async fn audio_is_streamed_with_range_support(app: Application) {
    fixture(&media_root(&app), "audio/sample.mp3", b"0123456789");

    let response = app.get("/stream/audio/audio/sample.mp3").await;
    response
        .assert_ok()
        .assert_header("accept-ranges", "bytes")
        .assert_header("content-type", "audio/mpeg")
        .assert_header("cache-control", "private, max-age=3600");
    assert_eq!(response.text(), "0123456789");

    let partial = app
        .get("/stream/audio/audio/sample.mp3")
        .header("range", "bytes=2-5")
        .await;
    partial
        .assert_status(206)
        .assert_header("content-range", "bytes 2-5/10")
        .assert_header("content-length", "4");
    assert_eq!(partial.text(), "2345");
}

#[laravel::test(app = media_app)]
async fn video_paths_fall_back_to_the_videos_directory(app: Application) {
    fixture(&media_root(&app), "videos/clip.mp4", b"video-bytes");

    app.get("/stream/video/clip.mp4")
        .await
        .assert_ok()
        .assert_header("content-type", "video/mp4");

    app.get("/stream/video/videos/clip.mp4").await.assert_ok();
}

#[laravel::test(app = media_app)]
async fn manuscript_images_are_streamed_from_the_media_root(app: Application) {
    fixture(&media_root(&app), "manuscripts/bundle/page-1.jpg", b"image-bytes");

    let response = app.get("/stream/image/manuscripts/bundle/page-1.jpg").await;
    response.assert_ok().assert_header("content-type", "image/jpeg");
    assert_eq!(response.text(), "image-bytes");
}

#[laravel::test(app = media_app)]
async fn missing_media_is_not_found(app: Application) {
    app.get("/stream/audio/does-not-exist.mp3").await.assert_not_found();
    app.get("/stream/video/does-not-exist.mp4").await.assert_not_found();
    app.get("/stream/image/does-not-exist.jpg").await.assert_not_found();
}

#[laravel::test(app = media_app)]
async fn media_outside_the_root_is_not_served(app: Application) {
    std::fs::write(media_root(&app).join("secret.txt"), b"secret").expect("the secret is written");

    app.get("/stream/audio/%2e%2e/secret.txt").await.assert_not_found();
    app.get("/stream/audio/%2e%2e%2fsecret.txt").await.assert_not_found();
}

#[cfg(unix)]
#[laravel::test(app = media_app)]
async fn symlinks_cannot_escape_the_media_root(app: Application) {
    let root = media_root(&app);
    fixture(&root, "audio/real.mp3", b"inside");

    let outside = root.with_extension("outside.txt");
    std::fs::write(&outside, b"outside").expect("the outside file is written");
    let link = root.join("audio/link.txt");
    std::os::unix::fs::symlink(&outside, &link).expect("the symlink is created");

    app.get("/stream/audio/audio/real.mp3").await.assert_ok();
    app.get("/stream/audio/audio/link.txt").await.assert_not_found();
}

#[laravel::test(app = media_app)]
async fn video_is_streamed_with_range_support(app: Application) {
    fixture(&media_root(&app), "videos/clip.mp4", b"0123456789");

    let response = app.get("/stream/video/videos/clip.mp4").await;
    response
        .assert_ok()
        .assert_header("accept-ranges", "bytes")
        .assert_header("content-type", "video/mp4")
        .assert_header("cache-control", "private, max-age=3600");
    assert_eq!(response.text(), "0123456789");

    let partial = app
        .get("/stream/video/videos/clip.mp4")
        .header("range", "bytes=2-5")
        .await;
    partial
        .assert_status(206)
        .assert_header("content-range", "bytes 2-5/10")
        .assert_header("content-length", "4");
    assert_eq!(partial.text(), "2345");

    let tail = app
        .get("/stream/video/videos/clip.mp4")
        .header("range", "bytes=7-")
        .await;
    tail.assert_status(206)
        .assert_header("content-range", "bytes 7-9/10")
        .assert_header("content-length", "3");
    assert_eq!(tail.text(), "789");
}

#[laravel::test(app = media_app)]
async fn audio_and_image_paths_fall_back_to_their_media_directories(app: Application) {
    fixture(&media_root(&app), "imports/legacy.mp3", b"legacy-audio");
    fixture(&media_root(&app), "images/covers/cover.jpg", b"cover-image");

    for path in ["/stream/audio/legacy.mp3", "/stream/audio/imports/legacy.mp3"] {
        let response = app.get(path).await;
        response.assert_ok().assert_header("content-type", "audio/mpeg");
        assert_eq!(response.text(), "legacy-audio");
    }

    let response = app.get("/stream/image/covers/cover.jpg").await;
    response.assert_ok().assert_header("content-type", "image/jpeg");
    assert_eq!(response.text(), "cover-image");
}

#[laravel::test(app = media_app)]
async fn percent_encoded_media_paths_are_streamed(app: Application) {
    fixture(&media_root(&app), "audio/my lesson.mp3", b"encoded-audio");
    fixture(&media_root(&app), "audio/درس 1.mp3", b"arabic-audio");

    let response = app.get("/stream/audio/audio/my%20lesson.mp3").await;
    response.assert_ok().assert_header("content-type", "audio/mpeg");
    assert_eq!(response.text(), "encoded-audio");

    let response = app.get("/stream/audio/audio/%D8%AF%D8%B1%D8%B3%201.mp3").await;
    response.assert_ok().assert_header("content-type", "audio/mpeg");
    assert_eq!(response.text(), "arabic-audio");
}

#[laravel::test(app = media_app)]
async fn active_content_types_are_never_streamed_from_the_media_root(app: Application) {
    let root = media_root(&app);
    fixture(&root, "images/evil.html", b"<script>alert(1)</script>");
    fixture(&root, "images/evil.svg", b"<svg onload=alert(1)></svg>");
    fixture(&root, "audio/evil.html", b"<script>alert(1)</script>");
    fixture(&root, "videos/evil.html", b"<script>alert(1)</script>");

    app.get("/stream/image/images/evil.html").await.assert_not_found();
    app.get("/stream/image/images/evil.svg").await.assert_not_found();
    app.get("/stream/audio/audio/evil.html").await.assert_not_found();
    app.get("/stream/video/videos/evil.html").await.assert_not_found();
}

#[laravel::test(app = media_app)]
async fn media_without_an_extension_uses_the_route_content_type(app: Application) {
    fixture(&media_root(&app), "audio/raw_audio", b"raw-audio");
    fixture(&media_root(&app), "videos/raw_video", b"raw-video");
    fixture(&media_root(&app), "images/raw_image", b"raw-image");

    app.get("/stream/audio/audio/raw_audio")
        .await
        .assert_ok()
        .assert_header("content-type", "audio/mpeg");
    app.get("/stream/video/raw_video")
        .await
        .assert_ok()
        .assert_header("content-type", "video/mp4");
    app.get("/stream/image/raw_image")
        .await
        .assert_ok()
        .assert_header("content-type", "image/jpeg");
}

#[laravel::test(app = media_app)]
async fn restricted_entity_media_requires_clearance(app: Application) -> laravel::Result<()> {
    let root = media_root(&app);
    fixture(&root, "audio/secret.mp3", b"secret-audio");
    fixture(&root, "manuscripts/restricted/page-1.jpg", b"secret-page");

    let mut audio = Audio::factory().create().await?;
    update!(audio {
        is_restricted: true,
        file_path: Some("audio/secret.mp3".to_owned()),
    })
    .await?;
    let mut manuscript = Manuscript::factory().create().await?;
    update!(manuscript { is_restricted: true }).await?;
    let mut page = ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, manuscript.id)
        .create()
        .await?;
    update!(page {
        metadata: serde_json::json!({ "image_url": "manuscripts/restricted/page-1.jpg" }),
    })
    .await?;

    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;

    app.get("/stream/audio/audio/secret.mp3").await.assert_not_found();
    app.get("/stream/audio/audio/secret.mp3")
        .acting_as(&researcher)
        .await
        .assert_not_found();
    app.get("/stream/audio/audio/secret.mp3")
        .acting_as(&verified)
        .await
        .assert_ok();

    app.get("/stream/image/manuscripts/restricted/page-1.jpg")
        .await
        .assert_not_found();
    app.get("/stream/image/manuscripts/restricted/page-1.jpg")
        .acting_as(&researcher)
        .await
        .assert_not_found();
    app.get("/stream/image/manuscripts/restricted/page-1.jpg")
        .acting_as(&verified)
        .await
        .assert_ok();

    Ok(())
}
