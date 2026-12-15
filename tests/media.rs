use std::path::{Path, PathBuf};

use laravel::testing::prelude::*;

/// Where media tests keep their fixtures, outside the repository.
const MEDIA_ROOT: &str = "/tmp/opencode/entityrev-media-tests";

fn media_app() -> Application {
    app::testing::configure().with_env("MEDIA_ROOT", MEDIA_ROOT).create()
}

/// Start a test from an empty media root and write `relative` with `contents`.
fn fixture(relative: &str, contents: &[u8]) -> PathBuf {
    let path = Path::new(MEDIA_ROOT).join(relative);
    std::fs::create_dir_all(path.parent().expect("the fixture has a directory")).expect("the media root is writable");
    std::fs::write(&path, contents).expect("the fixture is written");

    path
}

fn reset_media_root() {
    let _ = std::fs::remove_dir_all(MEDIA_ROOT);
    std::fs::create_dir_all(MEDIA_ROOT).expect("the media root is writable");
}

#[laravel::test(app = media_app)]
async fn audio_is_streamed_with_range_support(app: Application) {
    reset_media_root();
    fixture("audio/sample.mp3", b"0123456789");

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
    reset_media_root();
    fixture("videos/clip.mp4", b"video-bytes");

    app.get("/stream/video/clip.mp4")
        .await
        .assert_ok()
        .assert_header("content-type", "video/mp4");

    app.get("/stream/video/videos/clip.mp4").await.assert_ok();
}

#[laravel::test(app = media_app)]
async fn missing_media_is_not_found(app: Application) {
    reset_media_root();

    app.get("/stream/audio/does-not-exist.mp3").await.assert_not_found();
    app.get("/stream/video/does-not-exist.mp4").await.assert_not_found();
}

#[laravel::test(app = media_app)]
async fn media_outside_the_root_is_not_served(app: Application) {
    reset_media_root();
    std::fs::write(Path::new(MEDIA_ROOT).join("secret.txt"), b"secret").expect("the secret is written");

    app.get("/stream/audio/%2e%2e/secret.txt").await.assert_not_found();
    app.get("/stream/audio/%2e%2e%2fsecret.txt").await.assert_not_found();
}

#[cfg(unix)]
#[laravel::test(app = media_app)]
async fn symlinks_cannot_escape_the_media_root(app: Application) {
    reset_media_root();
    fixture("audio/real.mp3", b"inside");

    let outside = Path::new("/tmp/opencode/entityrev-media-outside.txt");
    std::fs::write(outside, b"outside").expect("the outside file is written");
    let link = Path::new(MEDIA_ROOT).join("audio/link.txt");
    std::os::unix::fs::symlink(outside, &link).expect("the symlink is created");

    app.get("/stream/audio/audio/real.mp3").await.assert_ok();
    app.get("/stream/audio/audio/link.txt").await.assert_not_found();
}
