use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

use app::config::media::Media;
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
        .assert_header("content-type", "audio/mpeg");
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
