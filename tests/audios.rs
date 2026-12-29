use app::models::{Audio, Author, Book, Category, MediaStatus, Series, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_audios(app: Application) {
    app.get("/audios").await.assert_redirect_to("/login");
    app.post("/audios")
        .form([("title", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_audios_and_filters_by_search_and_status(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Audio::factory().titled("Al-Shifa").create().await?;
    Audio::factory()
        .titled("Al-Qanun")
        .with_status(MediaStatus::Published)
        .create()
        .await?;
    let mut deleted = Audio::factory().titled("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/audios").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Audios/Index")
        .equals("audios.total", 2)
        .equals("audios.data.0.title", "Al-Qanun")
        .equals("audios.data.1.title", "Al-Shifa")
        .missing("audios.data.2");

    app.get("/audios?q=Shifa")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("audios.total", 1)
        .equals("audios.data.0.title", "Al-Shifa");

    app.get("/audios?status=published")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("audios.total", 1)
        .equals("audios.data.0.title", "Al-Qanun");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_audio_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/audios/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/audios/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Audios/Create")
        .equals("statuses.0.value", "draft")
        .equals("transcription_statuses.0.value", "not_started");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_an_audio(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let series = Series::factory().titled("Lessons").create().await?;
    let book = Book::factory().titled("Al-Shifa").create().await?;
    let base_audio = Audio::factory().titled("Original Recording").create().await?;
    let base_audio_id = base_audio.id.to_string();

    let response = app
        .post("/audios")
        .acting_as(&user)
        .form(vec![
            ("title", "Lesson One".to_owned()),
            ("subtitle", "Introduction".to_owned()),
            ("event_code", "EVT-AUDIO-1".to_owned()),
            ("speaker", "Ibn Sina".to_owned()),
            ("status", "verified".to_owned()),
            ("duration_ms", "65000".to_owned()),
            ("recording_date", "2024-05-01".to_owned()),
            ("series_id", series.id.to_string()),
            ("book_id", book.id.to_string()),
            ("base_audio_id", base_audio_id),
            ("keep_priority", "5".to_owned()),
            ("description", "A first lesson.".to_owned()),
        ])
        .await;

    let audio = Audio::first_where(Audio::title.eq("Lesson One"))
        .await?
        .expect("the audio was stored");

    response.assert_redirect_to(format!("/audios/{}", audio.id));
    assert_eq!(audio.slug, "lesson-one");
    assert_eq!(audio.event_code.as_deref(), Some("EVT-AUDIO-1"));
    assert_eq!(audio.status, MediaStatus::Verified);
    assert_eq!(audio.duration_ms, 65_000);
    assert!(audio.recording_date.is_some());
    assert_eq!(audio.series_id, Some(series.id));
    assert_eq!(audio.book_id, Some(book.id));
    assert_eq!(audio.base_audio_id, Some(base_audio.id));
    assert_eq!(audio.keep_priority, 5);

    Ok(())
}

#[laravel::test]
async fn recordings_can_share_an_event_code_and_search_by_it(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    for title in ["Session Part 1", "Session Part 2"] {
        app.post("/audios")
            .acting_as(&user)
            .form([("title", title), ("event_code", "EVT-SHARED")])
            .await
            .assert_redirect();
    }

    let recordings = Audio::query().filter(Audio::event_code.eq("EVT-SHARED")).get().await?;
    assert_eq!(recordings.len(), 2);

    app.get("/audios?q=EVT-SHARED")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("audios.total", 2);

    Ok(())
}

#[laravel::test]
async fn a_repeated_audio_title_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/audios")
            .acting_as(&user)
            .form([("title", "Lesson")])
            .await
            .assert_redirect();
    }

    let slugs = Audio::query()
        .filter(Audio::title.eq("Lesson"))
        .order_by(Audio::slug)
        .pluck(Audio::slug)
        .await?;

    assert_eq!(slugs, ["lesson", "lesson-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_an_audio_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/audios")
        .acting_as(&user)
        .form([
            ("title", ""),
            ("duration_ms", "-1"),
            ("base_audio_id", "00000000-0000-0000-0000-000000000000"),
            ("keep_priority", "-1"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["title", "duration_ms", "base_audio_id", "keep_priority"]);

    Ok(())
}

#[laravel::test]
async fn audio_provenance_defaults_to_keep_priority_one_and_accepts_an_original_recording(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/audios")
        .acting_as(&user)
        .form([("title", "Plain Audio")])
        .await
        .assert_redirect();

    let audio = Audio::first_where(Audio::title.eq("Plain Audio"))
        .await?
        .expect("the audio was stored");
    assert_eq!(audio.keep_priority, 1);
    assert_eq!(audio.base_audio_id, None);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_link_authors_and_categories_to_an_audio(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let author = Author::factory().named("Ibn Sina").create().await?;
    let category = Category::factory().named("Philosophy").create().await?;

    app.post("/audios")
        .acting_as(&user)
        .form(vec![
            ("title", "Lesson".to_owned()),
            ("author_ids[]", author.id.to_string()),
            ("category_ids[]", category.id.to_string()),
        ])
        .await
        .assert_redirect();

    let audio = Audio::first_where(Audio::title.eq("Lesson"))
        .await?
        .expect("the audio was stored");

    let authors = audio.authors().get().await?;
    assert_eq!(authors.len(), 1);
    assert_eq!(authors[0].full_name, "Ibn Sina");

    let categories = audio.categories().get().await?;
    assert_eq!(categories.len(), 1);
    assert_eq!(categories[0].name, "Philosophy");

    Ok(())
}

#[laravel::test]
async fn linking_a_missing_author_to_an_audio_is_rejected(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let ghost = laravel::str::Uuid::from_u128(1);

    app.post("/audios")
        .acting_as(&user)
        .form(vec![
            ("title", "Lesson".to_owned()),
            ("author_ids[]", ghost.to_string()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["author_ids.0"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_an_audio(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let base_audio = Audio::factory().titled("Original Recording").create().await?;
    let modified_at: laravel::time::Timestamp = "2026-12-01T10:00:00Z".parse().expect("timestamp");
    let audio = Audio::factory()
        .titled("Lesson One")
        .based_on(&base_audio)
        .with_keep_priority(7)
        .with_source("imports/audio/lesson", modified_at)
        .with_copy_symbol("أ")
        .create()
        .await?;

    app.get(format!("/audios/{}", audio.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Audios/Show")
        .equals("audio.title", "Lesson One")
        .equals("audio.slug", audio.slug)
        .equals("audio.copy_symbol", "أ")
        .equals("audio.base_audio.title", "Original Recording")
        .equals("audio.keep_priority", 7)
        .equals("audio.folder", "imports/audio/lesson");

    Ok(())
}

#[laravel::test]
async fn the_show_page_exposes_audio_playback_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let mut audio = Audio::factory().titled("Lesson One").create().await?;
    update!(audio {
        duration_ms: 65_000,
        format: "MP3".to_owned(),
        bitrate: Some(128),
        sample_rate: Some(44_100),
        channels: "Stereo".to_owned(),
        file_path: Some("audio/lesson one.mp3".to_owned()),
        stream_url: Some("https://cdn.example.test/lesson.mp3".to_owned()),
    })
    .await?;

    app.get(format!("/audios/{}", audio.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Audios/Show")
        .equals("audio.duration_ms", 65_000)
        .equals("audio.format", "MP3")
        .equals("audio.bitrate", 128)
        .equals("audio.sample_rate", 44_100)
        .equals("audio.channels", "Stereo")
        .equals("audio.file_path", "audio/lesson one.mp3")
        .equals("audio.stream_url", "https://cdn.example.test/lesson.mp3");

    Ok(())
}

#[laravel::test]
async fn the_show_page_lists_visible_event_recordings(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let mut first = Audio::factory().with_copy_symbol("002").create().await?;
    let mut second = Audio::factory().with_copy_symbol("001").create().await?;
    let mut restricted = Audio::factory().with_copy_symbol("003").create().await?;
    let mut other = Audio::factory().with_copy_symbol("004").create().await?;
    update!(first {
        event_code: Some("EV-AUDIO".to_owned()),
        file_path: Some("audio/two.mp3".to_owned()),
        duration_ms: 42_000,
    })
    .await?;
    update!(second {
        event_code: Some("EV-AUDIO".to_owned()),
        subtitle: Some("First Copy".to_owned()),
    })
    .await?;
    update!(restricted {
        event_code: Some("EV-AUDIO".to_owned()),
        is_restricted: true,
    })
    .await?;
    update!(other {
        event_code: Some("EV-OTHER".to_owned())
    })
    .await?;

    app.get(format!("/audios/{}", first.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Audios/Show")
        .equals("event_recordings.0.id", second.id.to_string())
        .equals("event_recordings.0.copy_symbol", "001")
        .equals("event_recordings.0.subtitle", "First Copy")
        .equals("event_recordings.1.id", first.id.to_string())
        .equals("event_recordings.1.copy_symbol", "002")
        .equals("event_recordings.1.file_path", "audio/two.mp3")
        .missing("event_recordings.2");

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_audio(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let audio = Audio::factory()
        .titled("Lesson One")
        .with_copy_symbol("ب")
        .create()
        .await?;
    Audio::factory().titled("Original Recording").create().await?;

    app.get(format!("/audios/{}/edit", audio.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Audios/Edit")
        .equals("audio.title", "Lesson One")
        .equals("audio.copy_symbol", "ب")
        .equals("statuses.0.value", "draft")
        .equals("base_audios.0.label", "Original Recording")
        .missing("base_audios.1");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_an_audio(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let audio = Audio::factory().titled("Old").create().await?;
    let base_audio = Audio::factory().titled("Original Recording").create().await?;
    let base_audio_id = base_audio.id.to_string();
    let original_slug = audio.slug.clone();

    app.patch(format!("/audios/{}", audio.id))
        .acting_as(&user)
        .form([
            ("title", "New"),
            ("status", "published"),
            ("is_featured", "1"),
            ("base_audio_id", base_audio_id.as_str()),
            ("keep_priority", "4"),
        ])
        .await
        .assert_redirect_to(format!("/audios/{}", audio.id));

    let updated = Audio::find_or_fail(audio.id).await?;
    assert_eq!(updated.title, "New");
    assert_eq!(updated.status, MediaStatus::Published);
    assert!(updated.is_featured);
    assert_eq!(updated.slug, original_slug);
    assert_eq!(updated.base_audio_id, Some(base_audio.id));
    assert_eq!(updated.keep_priority, 4);

    let own_id = audio.id.to_string();
    app.patch(format!("/audios/{}", audio.id))
        .acting_as(&user)
        .form([("title", "New"), ("base_audio_id", own_id.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["base_audio_id"]);

    Ok(())
}

#[laravel::test]
async fn audio_copy_symbol_is_trimmed_blank_is_null_and_length_is_limited(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/audios")
        .acting_as(&user)
        .form([
            ("title", "Padded audio symbol"),
            ("event_code", "AUD-PAD"),
            ("copy_symbol", "  أ  "),
        ])
        .await
        .assert_redirect();

    let padded = Audio::first_where(Audio::title.eq("Padded audio symbol"))
        .await?
        .expect("the padded audio was stored");
    assert_eq!(padded.copy_symbol.as_deref(), Some("أ"));

    app.post("/audios")
        .acting_as(&user)
        .form([
            ("title", "Blank audio symbol"),
            ("event_code", "AUD-BLANK"),
            ("copy_symbol", "   "),
        ])
        .await
        .assert_redirect();

    let blank = Audio::first_where(Audio::title.eq("Blank audio symbol"))
        .await?
        .expect("the blank audio was stored");
    assert_eq!(blank.copy_symbol, None);

    let too_long = "أ".repeat(21);
    app.post("/audios")
        .acting_as(&user)
        .form([
            ("title", "Too long audio symbol"),
            ("event_code", "AUD-LONG"),
            ("copy_symbol", too_long.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);
    assert!(
        Audio::first_where(Audio::title.eq("Too long audio symbol"))
            .await?
            .is_none()
    );

    let exact = "أ".repeat(20);
    app.post("/audios")
        .acting_as(&user)
        .form([
            ("title", "Exact audio symbol"),
            ("event_code", "AUD-EXACT"),
            ("copy_symbol", exact.as_str()),
        ])
        .await
        .assert_redirect();
    let exact_row = Audio::first_where(Audio::title.eq("Exact audio symbol"))
        .await?
        .expect("the exact-length symbol was stored");
    assert_eq!(exact_row.copy_symbol.as_deref(), Some(exact.as_str()));

    for (title, symbol) in [("Hamza audio symbol", "أ"), ("Alef audio symbol", "ا")] {
        app.post("/audios")
            .acting_as(&user)
            .form([("title", title), ("event_code", "AUD-HAMZA"), ("copy_symbol", symbol)])
            .await
            .assert_redirect();
    }
    let hamza_symbols = Audio::query().filter(Audio::event_code.eq("AUD-HAMZA")).get().await?;
    assert_eq!(hamza_symbols.len(), 2);
    assert!(hamza_symbols.iter().any(|row| row.copy_symbol.as_deref() == Some("أ")));
    assert!(hamza_symbols.iter().any(|row| row.copy_symbol.as_deref() == Some("ا")));

    Ok(())
}

#[laravel::test]
async fn audio_copy_symbol_is_unique_per_event_code_including_soft_deleted_rows(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let mut existing = Audio::factory()
        .titled("Existing audio")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(existing {
        event_code: Some("AUD-GRP".to_owned())
    })
    .await?;

    app.post("/audios")
        .acting_as(&user)
        .form([
            ("title", "Duplicate audio"),
            ("event_code", "AUD-GRP"),
            ("copy_symbol", "أ"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"])
        .assert_invalid_messages(&[("copy_symbol", "رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.")]);
    assert!(Audio::first_where(Audio::title.eq("Duplicate audio")).await?.is_none());

    app.post("/audios")
        .acting_as(&user)
        .form([
            ("title", "Other event audio"),
            ("event_code", "AUD-OTHER"),
            ("copy_symbol", "أ"),
        ])
        .await
        .assert_redirect();
    let other = Audio::first_where(Audio::title.eq("Other event audio"))
        .await?
        .expect("the audio under another event code was stored");
    assert_eq!(other.copy_symbol.as_deref(), Some("أ"));

    for title in ["Null audio one", "Null audio two"] {
        app.post("/audios")
            .acting_as(&user)
            .form([("title", title), ("event_code", "AUD-NULL"), ("copy_symbol", "")])
            .await
            .assert_redirect();
    }
    let null_symbols = Audio::query().filter(Audio::event_code.eq("AUD-NULL")).get().await?;
    assert_eq!(null_symbols.len(), 2);
    assert!(null_symbols.iter().all(|audio| audio.copy_symbol.is_none()));

    update!(existing {
        deleted_at: Some(laravel::now())
    })
    .await?;
    app.post("/audios")
        .acting_as(&user)
        .form([
            ("title", "Reuses deleted audio symbol"),
            ("event_code", "AUD-GRP"),
            ("copy_symbol", "  أ  "),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"])
        .assert_invalid_messages(&[("copy_symbol", "رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.")]);
    assert!(
        Audio::first_where(Audio::title.eq("Reuses deleted audio symbol"))
            .await?
            .is_none()
    );

    Ok(())
}

#[laravel::test]
async fn updating_an_audio_copy_symbol_enforces_uniqueness_and_supports_partial_updates(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let mut first = Audio::factory()
        .titled("First audio copy")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(first {
        event_code: Some("AUD-UPD".to_owned())
    })
    .await?;
    let mut second = Audio::factory()
        .titled("Second audio copy")
        .with_copy_symbol("ب")
        .create()
        .await?;
    update!(second {
        event_code: Some("AUD-UPD".to_owned())
    })
    .await?;
    let mut third = Audio::factory()
        .titled("Third audio copy")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(third {
        event_code: Some("AUD-OTHER".to_owned())
    })
    .await?;

    let second_uri = format!("/audios/{}", second.id);
    let third_uri = format!("/audios/{}", third.id);

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", "أ")])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"])
        .assert_invalid_messages(&[("copy_symbol", "رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.")]);
    assert_eq!(Audio::find_or_fail(second.id).await?.copy_symbol.as_deref(), Some("ب"));

    app.patch(&third_uri)
        .acting_as(&user)
        .form([("event_code", "AUD-UPD")])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);
    assert_eq!(
        Audio::find_or_fail(third.id).await?.event_code.as_deref(),
        Some("AUD-OTHER")
    );

    update!(first {
        deleted_at: Some(laravel::now())
    })
    .await?;
    app.patch(&third_uri)
        .acting_as(&user)
        .form([("event_code", "AUD-UPD")])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("title", "Second audio renamed")])
        .await
        .assert_redirect_to(format!("/audios/{}", second.id));
    let renamed = Audio::find_or_fail(second.id).await?;
    assert_eq!(renamed.title, "Second audio renamed");
    assert_eq!(renamed.copy_symbol.as_deref(), Some("ب"));

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("event_code", "AUD-UPD"), ("copy_symbol", "ب")])
        .await
        .assert_redirect_to(format!("/audios/{}", second.id));
    assert_eq!(Audio::find_or_fail(second.id).await?.copy_symbol.as_deref(), Some("ب"));

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", "ج")])
        .await
        .assert_redirect_to(format!("/audios/{}", second.id));
    assert_eq!(Audio::find_or_fail(second.id).await?.copy_symbol.as_deref(), Some("ج"));

    let patch_too_long = "ب".repeat(21);
    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", patch_too_long.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);
    assert_eq!(Audio::find_or_fail(second.id).await?.copy_symbol.as_deref(), Some("ج"));

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", "   ")])
        .await
        .assert_redirect_to(format!("/audios/{}", second.id));
    let cleared = Audio::find_or_fail(second.id).await?;
    assert_eq!(cleared.copy_symbol, None);
    assert_eq!(cleared.event_code.as_deref(), Some("AUD-UPD"));

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_an_audio(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let audio = Audio::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/audios/{}", audio.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/audios/{}", audio.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/audios");

    let deleted = Audio::find_or_fail(audio.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/audios/{}", audio.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_audios(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let audio = Audio::factory().create().await?;
    let uri = format!("/audios/{}", audio.id);

    app.post("/audios")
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
async fn a_restricted_audio_is_hidden_from_roles_without_clearance(app: Application) -> laravel::Result<()> {
    let mut item = Audio::factory().create().await?;
    update!(item { is_restricted: true }).await?;
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;
    let uri = format!("/audios/{}", item.id);

    app.get(&uri).acting_as(&researcher).await.assert_status(403);
    app.get(&uri).acting_as(&verified).await.assert_ok();

    app.get("/audios")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("audios.total", 0);
    app.get("/audios")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("audios.total", 1);

    app.get(format!("/audios/{}/edit", item.id))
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
async fn a_chief_editor_can_restore_a_deleted_audio(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let item = Audio::factory().create().await?;

    app.delete(format!("/audios/{}", item.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/audios");
    assert!(Audio::find_or_fail(item.id).await?.deleted_at.is_some());

    app.post(format!("/audios/{}/restore", item.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/audios");
    assert!(Audio::find_or_fail(item.id).await?.deleted_at.is_none());

    Ok(())
}
