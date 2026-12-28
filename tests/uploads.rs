use app::models::{Book, Publisher, User, UserRole};
use laravel::http::client::Attachment;
use laravel::storage;
use laravel::testing::prelude::*;

fn mp3() -> Attachment {
    Attachment::from_data(vec![0x49, 0x44, 0x33, 0x04, 0x00, 0x00], "lesson.mp3")
}

fn wav() -> Attachment {
    Attachment::from_data(b"RIFF\x24\x00\x00\x00WAVE".to_vec(), "lesson.wav")
}

fn mp4() -> Attachment {
    Attachment::from_data(b"\x00\x00\x00\x18ftypisom".to_vec(), "lecture.mp4")
}

#[laravel::test]
async fn uploads_require_authentication(app: Application) -> laravel::Result<()> {
    app.post("/uploads/covers")
        .attach("file", Attachment::fake_image("cover.png", 8, 8))
        .await
        .assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn uploads_require_media_upload_permission(app: Application) -> laravel::Result<()> {
    storage::fake("public")?;
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let transcriber = User::factory().with_role(UserRole::Transcriber).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    for user in [&researcher, &transcriber, &cataloger] {
        app.post("/uploads/covers")
            .acting_as(user)
            .attach("file", Attachment::fake_image("cover.png", 8, 8))
            .await
            .assert_status(403);
    }

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.post("/uploads/covers")
        .acting_as(&editor)
        .attach("file", Attachment::fake_image("cover.png", 8, 8))
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn curators_can_upload_every_entity_asset_kind(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let disk = storage::fake("public")?;
    let cases = [
        (
            "/uploads/covers",
            Attachment::fake_image("cover.png", 16, 16),
            "covers/",
            "image/png",
        ),
        (
            "/uploads/logos",
            Attachment::fake_image("logo.png", 16, 16),
            "logos/",
            "image/png",
        ),
        (
            "/uploads/thumbnails",
            Attachment::fake_image("thumb.png", 16, 16),
            "thumbs/",
            "image/png",
        ),
        (
            "/uploads/books",
            Attachment::from_data(b"%PDF-1.7\n%".to_vec(), "book.pdf"),
            "books/",
            "application/pdf",
        ),
        (
            "/uploads/manuscripts",
            Attachment::from_data(b"%PDF-1.7\n%".to_vec(), "manuscript.pdf"),
            "manuscripts/",
            "application/pdf",
        ),
        ("/uploads/audios", mp3(), "audio/", "audio/mpeg"),
        ("/uploads/videos", mp4(), "videos/", "video/mp4"),
    ];

    for (url, attachment, directory, mime) in cases {
        let response = app.post(url).acting_as(&user).attach("file", attachment).await;
        let data = response.assert_ok().json();
        let path = data["path"].as_str().expect("the response names the stored path");

        assert!(path.starts_with(directory), "{url} stored {path} outside {directory}");
        assert_eq!(data["mime"], mime, "{url} reported the detected mime");
        assert!(data["url"].as_str().is_some_and(|value| value.contains(path)));
        assert!(data["size"].as_u64().is_some_and(|size| size > 0));
        assert!(data["name"].as_str().is_some_and(|name| !name.is_empty()));
        disk.assert_exists(path).await;
    }

    for (url, attachment) in [("/uploads/audios", wav())] {
        let response = app.post(url).acting_as(&user).attach("file", attachment).await;
        let data = response.assert_ok().json();
        let path = data["path"].as_str().expect("the response names the stored path");
        assert!(path.starts_with("audio/"));
        assert_eq!(data["mime"], "audio/x-wav");
        disk.assert_exists(path).await;
    }

    Ok(())
}

#[laravel::test]
async fn uploads_reject_missing_and_invalid_files(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    storage::fake("public")?;

    app.post("/uploads/covers")
        .acting_as(&user)
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    app.post("/uploads/covers")
        .acting_as(&user)
        .attach("file", Attachment::from_data(b"plain text".to_vec(), "cover.png"))
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    app.post("/uploads/covers")
        .acting_as(&user)
        .attach("file", Attachment::fake("huge.png", 3_000))
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    app.post("/uploads/books")
        .acting_as(&user)
        .attach("file", Attachment::from_data(b"plain text".to_vec(), "book.pdf"))
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    app.post("/uploads/audios")
        .acting_as(&user)
        .attach("file", mp4())
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    app.post("/uploads/videos")
        .acting_as(&user)
        .attach("file", mp3())
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    app.post("/uploads/covers")
        .acting_as(&user)
        .attach(
            "file",
            Attachment::from_data(b"<html><script>alert(1)</script></html>".to_vec(), "cover.jpg"),
        )
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    Ok(())
}

#[laravel::test]
async fn entity_forms_persist_paths_returned_by_uploads(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    storage::fake("public")?;

    let cover = app
        .post("/uploads/covers")
        .acting_as(&user)
        .attach("file", Attachment::fake_image("cover.png", 8, 8))
        .await
        .json();
    let file = app
        .post("/uploads/books")
        .acting_as(&user)
        .attach("file", Attachment::from_data(b"%PDF-1.7\n%".to_vec(), "book.pdf"))
        .await
        .json();
    let cover_path = cover["path"].as_str().expect("cover path").to_owned();
    let file_path = file["path"].as_str().expect("file path").to_owned();

    app.post("/books")
        .acting_as(&user)
        .form([
            ("title", "Uploaded Book"),
            ("cover_path", cover_path.as_str()),
            ("file_path", file_path.as_str()),
        ])
        .await
        .assert_redirect();

    let book = Book::first_where(Book::title.eq("Uploaded Book"))
        .await?
        .expect("the book was stored");
    assert_eq!(book.cover_path.as_deref(), Some(cover_path.as_str()));
    assert_eq!(book.file_path.as_deref(), Some(file_path.as_str()));

    let logo = app
        .post("/uploads/logos")
        .acting_as(&user)
        .attach("file", Attachment::fake_image("logo.png", 8, 8))
        .await
        .json();
    let logo_path = logo["path"].as_str().expect("logo path").to_owned();
    app.post("/publishers")
        .acting_as(&user)
        .form([("name", "Uploaded Publisher"), ("logo_path", logo_path.as_str())])
        .await
        .assert_redirect();

    let publisher = Publisher::first_where(Publisher::name.eq("Uploaded Publisher"))
        .await?
        .expect("the publisher was stored");
    assert_eq!(publisher.logo_path.as_deref(), Some(logo_path.as_str()));

    Ok(())
}
