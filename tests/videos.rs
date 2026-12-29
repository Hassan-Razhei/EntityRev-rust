use app::models::{Audio, Author, Category, MediaStatus, User, UserRole, Video};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_videos(app: Application) {
    app.get("/videos").await.assert_redirect_to("/login");
    app.post("/videos")
        .form([("title", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_videos_and_filters_by_search_and_status(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Video::factory().titled("Al-Shifa").create().await?;
    Video::factory()
        .titled("Al-Qanun")
        .with_status(MediaStatus::Published)
        .create()
        .await?;
    let mut deleted = Video::factory().titled("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/videos").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Videos/Index")
        .equals("videos.total", 2)
        .equals("videos.data.0.title", "Al-Qanun")
        .equals("videos.data.1.title", "Al-Shifa")
        .missing("videos.data.2");

    app.get("/videos?q=Shifa")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("videos.total", 1)
        .equals("videos.data.0.title", "Al-Shifa");

    app.get("/videos?status=published")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("videos.total", 1)
        .equals("videos.data.0.title", "Al-Qanun");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_video_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/videos/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/videos/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Videos/Create")
        .equals("statuses.0.value", "draft")
        .equals("transcription_statuses.0.value", "not_started");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_video(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let audio = Audio::factory().titled("Lesson One").create().await?;
    let base_video = Video::factory().titled("Original Lecture").create().await?;
    let base_video_id = base_video.id.to_string();

    let response = app
        .post("/videos")
        .acting_as(&user)
        .form(vec![
            ("title", "Lecture One".to_owned()),
            ("subtitle", "Introduction".to_owned()),
            ("event_code", "EVT-VIDEO-1".to_owned()),
            ("speaker", "Ibn Sina".to_owned()),
            ("status", "verified".to_owned()),
            ("duration_ms", "90000".to_owned()),
            ("resolution", "1080p".to_owned()),
            ("recording_date", "2024-05-01".to_owned()),
            ("audio_id", audio.id.to_string()),
            ("base_video_id", base_video_id),
            ("keep_priority", "6".to_owned()),
            ("animated_preview_path", "previews/lecture.gif".to_owned()),
            ("description", "A first lecture.".to_owned()),
        ])
        .await;

    let video = Video::first_where(Video::title.eq("Lecture One"))
        .await?
        .expect("the video was stored");

    response.assert_redirect_to(format!("/videos/{}", video.id));
    assert_eq!(video.slug, "lecture-one");
    assert_eq!(video.event_code.as_deref(), Some("EVT-VIDEO-1"));
    assert_eq!(video.status, MediaStatus::Verified);
    assert_eq!(video.duration_ms, 90_000);
    assert_eq!(video.resolution.as_deref(), Some("1080p"));
    assert!(video.recording_date.is_some());
    assert_eq!(video.audio_id, Some(audio.id));
    assert_eq!(video.base_video_id, Some(base_video.id));
    assert_eq!(video.keep_priority, 6);
    assert_eq!(video.animated_preview_path.as_deref(), Some("previews/lecture.gif"));

    Ok(())
}

#[laravel::test]
async fn recordings_can_share_an_event_code_and_search_by_it(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    for title in ["Session Video 1", "Session Video 2"] {
        app.post("/videos")
            .acting_as(&user)
            .form([("title", title), ("event_code", "EVT-VIDEO-SHARED")])
            .await
            .assert_redirect();
    }

    let recordings = Video::query()
        .filter(Video::event_code.eq("EVT-VIDEO-SHARED"))
        .get()
        .await?;
    assert_eq!(recordings.len(), 2);

    app.get("/videos?q=EVT-VIDEO-SHARED")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("videos.total", 2);

    Ok(())
}

#[laravel::test]
async fn a_repeated_video_title_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/videos")
            .acting_as(&user)
            .form([("title", "Lecture")])
            .await
            .assert_redirect();
    }

    let slugs = Video::query()
        .filter(Video::title.eq("Lecture"))
        .order_by(Video::slug)
        .pluck(Video::slug)
        .await?;

    assert_eq!(slugs, ["lecture", "lecture-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_video_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let long_preview = "p".repeat(1001);

    app.post("/videos")
        .acting_as(&user)
        .form([
            ("title", ""),
            ("duration_ms", "-1"),
            ("base_video_id", "00000000-0000-0000-0000-000000000000"),
            ("keep_priority", "-1"),
            ("animated_preview_path", long_preview.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&[
            "title",
            "duration_ms",
            "base_video_id",
            "keep_priority",
            "animated_preview_path",
        ]);

    Ok(())
}

#[laravel::test]
async fn video_provenance_defaults_to_keep_priority_one_without_an_original_recording(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/videos")
        .acting_as(&user)
        .form([("title", "Plain Video")])
        .await
        .assert_redirect();

    let video = Video::first_where(Video::title.eq("Plain Video"))
        .await?
        .expect("the video was stored");
    assert_eq!(video.keep_priority, 1);
    assert_eq!(video.base_video_id, None);
    assert_eq!(video.animated_preview_path, None);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_link_authors_and_categories_to_a_video(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let author = Author::factory().named("Ibn Sina").create().await?;
    let category = Category::factory().named("Philosophy").create().await?;

    app.post("/videos")
        .acting_as(&user)
        .form(vec![
            ("title", "Lecture".to_owned()),
            ("author_ids[]", author.id.to_string()),
            ("category_ids[]", category.id.to_string()),
        ])
        .await
        .assert_redirect();

    let video = Video::first_where(Video::title.eq("Lecture"))
        .await?
        .expect("the video was stored");

    let authors = video.authors().get().await?;
    assert_eq!(authors.len(), 1);
    assert_eq!(authors[0].full_name, "Ibn Sina");

    let categories = video.categories().get().await?;
    assert_eq!(categories.len(), 1);
    assert_eq!(categories[0].name, "Philosophy");

    Ok(())
}

#[laravel::test]
async fn linking_a_missing_author_to_a_video_is_rejected(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let ghost = laravel::str::Uuid::from_u128(1);

    app.post("/videos")
        .acting_as(&user)
        .form(vec![
            ("title", "Lecture".to_owned()),
            ("author_ids[]", ghost.to_string()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["author_ids.0"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_video(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let base_video = Video::factory().titled("Original Lecture").create().await?;
    let modified_at: laravel::time::Timestamp = "2026-12-01T10:00:00Z".parse().expect("timestamp");
    let video = Video::factory()
        .titled("Lecture One")
        .based_on(&base_video)
        .with_keep_priority(8)
        .with_source("imports/videos/lecture", modified_at)
        .with_animated_preview("previews/lecture.gif")
        .with_copy_symbol("أ")
        .create()
        .await?;

    app.get(format!("/videos/{}", video.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Videos/Show")
        .equals("video.title", "Lecture One")
        .equals("video.slug", video.slug)
        .equals("video.copy_symbol", "أ")
        .equals("video.base_video.title", "Original Lecture")
        .equals("video.keep_priority", 8)
        .equals("video.folder", "imports/videos/lecture")
        .equals("video.animated_preview_path", "previews/lecture.gif");

    Ok(())
}

#[laravel::test]
async fn the_show_page_exposes_video_playback_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let mut video = Video::factory().titled("Lecture One").create().await?;
    update!(video {
        duration_ms: 90_000,
        format: "MP4".to_owned(),
        resolution: Some("1080p".to_owned()),
        width_pixels: Some(1920),
        height_pixels: Some(1080),
        file_path: Some("videos/lecture one.mp4".to_owned()),
        stream_url: Some("https://cdn.example.test/lecture.mp4".to_owned()),
    })
    .await?;

    app.get(format!("/videos/{}", video.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Videos/Show")
        .equals("video.duration_ms", 90_000)
        .equals("video.format", "MP4")
        .equals("video.resolution", "1080p")
        .equals("video.width_pixels", 1920)
        .equals("video.height_pixels", 1080)
        .equals("video.file_path", "videos/lecture one.mp4")
        .equals("video.stream_url", "https://cdn.example.test/lecture.mp4");

    Ok(())
}

#[laravel::test]
async fn the_show_page_lists_event_recordings(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let mut first = Video::factory().with_copy_symbol("002").create().await?;
    let mut second = Video::factory().with_copy_symbol("001").create().await?;
    let mut other = Video::factory().with_copy_symbol("003").create().await?;
    update!(first {
        event_code: Some("EV-VIDEO".to_owned()),
        file_path: Some("videos/two.mp4".to_owned()),
        thumbnail_path: Some("thumbs/two.jpg".to_owned()),
        duration_ms: 42_000,
    })
    .await?;
    update!(second {
        event_code: Some("EV-VIDEO".to_owned()),
        subtitle: Some("First Copy".to_owned()),
    })
    .await?;
    update!(other {
        event_code: Some("EV-OTHER".to_owned())
    })
    .await?;

    app.get(format!("/videos/{}", first.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Videos/Show")
        .equals("event_recordings.0.id", second.id.to_string())
        .equals("event_recordings.0.copy_symbol", "001")
        .equals("event_recordings.0.subtitle", "First Copy")
        .equals("event_recordings.1.id", first.id.to_string())
        .equals("event_recordings.1.copy_symbol", "002")
        .equals("event_recordings.1.file_path", "videos/two.mp4")
        .equals("event_recordings.1.cover_path", "thumbs/two.jpg")
        .equals("event_recordings.1.format", first.format.as_str());

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_video(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let video = Video::factory()
        .titled("Lecture One")
        .with_copy_symbol("ب")
        .create()
        .await?;
    Video::factory().titled("Original Lecture").create().await?;

    app.get(format!("/videos/{}/edit", video.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Videos/Edit")
        .equals("video.title", "Lecture One")
        .equals("video.copy_symbol", "ب")
        .equals("statuses.0.value", "draft")
        .equals("base_videos.0.label", "Original Lecture")
        .missing("base_videos.1");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_video(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let video = Video::factory().titled("Old").create().await?;
    let base_video = Video::factory().titled("Original Lecture").create().await?;
    let base_video_id = base_video.id.to_string();
    let original_slug = video.slug.clone();

    app.patch(format!("/videos/{}", video.id))
        .acting_as(&user)
        .form([
            ("title", "New"),
            ("status", "published"),
            ("is_featured", "1"),
            ("base_video_id", base_video_id.as_str()),
            ("keep_priority", "3"),
            ("animated_preview_path", "previews/new.gif"),
        ])
        .await
        .assert_redirect_to(format!("/videos/{}", video.id));

    let updated = Video::find_or_fail(video.id).await?;
    assert_eq!(updated.title, "New");
    assert_eq!(updated.status, MediaStatus::Published);
    assert!(updated.is_featured);
    assert_eq!(updated.slug, original_slug);
    assert_eq!(updated.base_video_id, Some(base_video.id));
    assert_eq!(updated.keep_priority, 3);
    assert_eq!(updated.animated_preview_path.as_deref(), Some("previews/new.gif"));

    let own_id = video.id.to_string();
    app.patch(format!("/videos/{}", video.id))
        .acting_as(&user)
        .form([("title", "New"), ("base_video_id", own_id.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["base_video_id"]);

    Ok(())
}

#[laravel::test]
async fn video_copy_symbol_is_trimmed_blank_is_null_and_length_is_limited(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/videos")
        .acting_as(&user)
        .form([
            ("title", "Padded video symbol"),
            ("event_code", "VID-PAD"),
            ("copy_symbol", "  أ  "),
        ])
        .await
        .assert_redirect();

    let padded = Video::first_where(Video::title.eq("Padded video symbol"))
        .await?
        .expect("the padded video was stored");
    assert_eq!(padded.copy_symbol.as_deref(), Some("أ"));

    app.post("/videos")
        .acting_as(&user)
        .form([
            ("title", "Blank video symbol"),
            ("event_code", "VID-BLANK"),
            ("copy_symbol", "   "),
        ])
        .await
        .assert_redirect();

    let blank = Video::first_where(Video::title.eq("Blank video symbol"))
        .await?
        .expect("the blank video was stored");
    assert_eq!(blank.copy_symbol, None);

    let too_long = "أ".repeat(21);
    app.post("/videos")
        .acting_as(&user)
        .form([
            ("title", "Too long video symbol"),
            ("event_code", "VID-LONG"),
            ("copy_symbol", too_long.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);
    assert!(
        Video::first_where(Video::title.eq("Too long video symbol"))
            .await?
            .is_none()
    );

    let exact = "أ".repeat(20);
    app.post("/videos")
        .acting_as(&user)
        .form([
            ("title", "Exact video symbol"),
            ("event_code", "VID-EXACT"),
            ("copy_symbol", exact.as_str()),
        ])
        .await
        .assert_redirect();
    let exact_row = Video::first_where(Video::title.eq("Exact video symbol"))
        .await?
        .expect("the exact-length symbol was stored");
    assert_eq!(exact_row.copy_symbol.as_deref(), Some(exact.as_str()));

    for (title, symbol) in [("Hamza video symbol", "أ"), ("Alef video symbol", "ا")] {
        app.post("/videos")
            .acting_as(&user)
            .form([("title", title), ("event_code", "VID-HAMZA"), ("copy_symbol", symbol)])
            .await
            .assert_redirect();
    }
    let hamza_symbols = Video::query().filter(Video::event_code.eq("VID-HAMZA")).get().await?;
    assert_eq!(hamza_symbols.len(), 2);
    assert!(hamza_symbols.iter().any(|row| row.copy_symbol.as_deref() == Some("أ")));
    assert!(hamza_symbols.iter().any(|row| row.copy_symbol.as_deref() == Some("ا")));

    Ok(())
}

#[laravel::test]
async fn video_copy_symbol_is_unique_per_event_code_including_soft_deleted_rows(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let mut existing = Video::factory()
        .titled("Existing video")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(existing {
        event_code: Some("VID-GRP".to_owned())
    })
    .await?;

    app.post("/videos")
        .acting_as(&user)
        .form([
            ("title", "Duplicate video"),
            ("event_code", "VID-GRP"),
            ("copy_symbol", "أ"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"])
        .assert_invalid_messages(&[("copy_symbol", "رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.")]);
    assert!(Video::first_where(Video::title.eq("Duplicate video")).await?.is_none());

    app.post("/videos")
        .acting_as(&user)
        .form([
            ("title", "Other event video"),
            ("event_code", "VID-OTHER"),
            ("copy_symbol", "أ"),
        ])
        .await
        .assert_redirect();
    let other = Video::first_where(Video::title.eq("Other event video"))
        .await?
        .expect("the video under another event code was stored");
    assert_eq!(other.copy_symbol.as_deref(), Some("أ"));

    for title in ["Null video one", "Null video two"] {
        app.post("/videos")
            .acting_as(&user)
            .form([("title", title), ("event_code", "VID-NULL"), ("copy_symbol", "")])
            .await
            .assert_redirect();
    }
    let null_symbols = Video::query().filter(Video::event_code.eq("VID-NULL")).get().await?;
    assert_eq!(null_symbols.len(), 2);
    assert!(null_symbols.iter().all(|video| video.copy_symbol.is_none()));

    update!(existing {
        deleted_at: Some(laravel::now())
    })
    .await?;
    app.post("/videos")
        .acting_as(&user)
        .form([
            ("title", "Reuses deleted video symbol"),
            ("event_code", "VID-GRP"),
            ("copy_symbol", "  أ  "),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"])
        .assert_invalid_messages(&[("copy_symbol", "رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.")]);
    assert!(
        Video::first_where(Video::title.eq("Reuses deleted video symbol"))
            .await?
            .is_none()
    );

    Ok(())
}

#[laravel::test]
async fn updating_a_video_copy_symbol_enforces_uniqueness_and_supports_partial_updates(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let mut first = Video::factory()
        .titled("First video copy")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(first {
        event_code: Some("VID-UPD".to_owned())
    })
    .await?;
    let mut second = Video::factory()
        .titled("Second video copy")
        .with_copy_symbol("ب")
        .create()
        .await?;
    update!(second {
        event_code: Some("VID-UPD".to_owned())
    })
    .await?;
    let mut third = Video::factory()
        .titled("Third video copy")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(third {
        event_code: Some("VID-OTHER".to_owned())
    })
    .await?;

    let second_uri = format!("/videos/{}", second.id);
    let third_uri = format!("/videos/{}", third.id);

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", "أ")])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"])
        .assert_invalid_messages(&[("copy_symbol", "رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.")]);
    assert_eq!(Video::find_or_fail(second.id).await?.copy_symbol.as_deref(), Some("ب"));

    app.patch(&third_uri)
        .acting_as(&user)
        .form([("event_code", "VID-UPD")])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);
    assert_eq!(
        Video::find_or_fail(third.id).await?.event_code.as_deref(),
        Some("VID-OTHER")
    );

    update!(first {
        deleted_at: Some(laravel::now())
    })
    .await?;
    app.patch(&third_uri)
        .acting_as(&user)
        .form([("event_code", "VID-UPD")])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("title", "Second video renamed")])
        .await
        .assert_redirect_to(format!("/videos/{}", second.id));
    let renamed = Video::find_or_fail(second.id).await?;
    assert_eq!(renamed.title, "Second video renamed");
    assert_eq!(renamed.copy_symbol.as_deref(), Some("ب"));

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("event_code", "VID-UPD"), ("copy_symbol", "ب")])
        .await
        .assert_redirect_to(format!("/videos/{}", second.id));
    assert_eq!(Video::find_or_fail(second.id).await?.copy_symbol.as_deref(), Some("ب"));

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", "ج")])
        .await
        .assert_redirect_to(format!("/videos/{}", second.id));
    assert_eq!(Video::find_or_fail(second.id).await?.copy_symbol.as_deref(), Some("ج"));

    let patch_too_long = "ب".repeat(21);
    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", patch_too_long.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);
    assert_eq!(Video::find_or_fail(second.id).await?.copy_symbol.as_deref(), Some("ج"));

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", "   ")])
        .await
        .assert_redirect_to(format!("/videos/{}", second.id));
    let cleared = Video::find_or_fail(second.id).await?;
    assert_eq!(cleared.copy_symbol, None);
    assert_eq!(cleared.event_code.as_deref(), Some("VID-UPD"));

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_video(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let video = Video::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/videos/{}", video.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/videos/{}", video.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/videos");

    let deleted = Video::find_or_fail(video.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/videos/{}", video.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_videos(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let video = Video::factory().create().await?;
    let uri = format!("/videos/{}", video.id);

    app.post("/videos")
        .acting_as(&user)
        .form([("title", "Nope")])
        .await
        .assert_status(403);
    app.patch(&uri)
        .acting_as(&user)
        .form([("title", "Nope")])
        .await
        .assert_status(403);
    app.delete(&uri).acting_as(&user).await.assert_status(403);

    Ok(())
}

#[laravel::test]
async fn a_restricted_video_is_hidden_from_roles_without_clearance(app: Application) -> laravel::Result<()> {
    let mut item = Video::factory().create().await?;
    update!(item { is_restricted: true }).await?;
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;
    let uri = format!("/videos/{}", item.id);

    app.get(&uri).acting_as(&researcher).await.assert_status(403);
    app.get(&uri).acting_as(&verified).await.assert_ok();

    app.get("/videos")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("videos.total", 0);
    app.get("/videos")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("videos.total", 1);

    app.get(format!("/videos/{}/edit", item.id))
        .acting_as(&cataloger)
        .await
        .assert_status(403);
    app.patch(&uri)
        .acting_as(&cataloger)
        .form([("title", "Restricted change")])
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn a_chief_editor_can_restore_a_deleted_video(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let item = Video::factory().create().await?;

    app.delete(format!("/videos/{}", item.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/videos");
    assert!(Video::find_or_fail(item.id).await?.deleted_at.is_some());

    app.post(format!("/videos/{}/restore", item.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/videos");
    assert!(Video::find_or_fail(item.id).await?.deleted_at.is_none());

    Ok(())
}
