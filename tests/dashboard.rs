use app::models::{Author, Book, Manuscript, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn dashboard_shows_every_prop_to_the_super_admin(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    Book::factory().titled("Al-Shifa").create().await?;

    app.get("/superadmin/dashboard")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("AdminDashboard/Index")
        .equals("stats.books", 1)
        .equals("stats.users", 1)
        .equals("stats.books_draft", 1)
        .equals("stats.studio_books", 1)
        .equals("stats.funnel_drafts", 1)
        .equals("books.meta.total", 1)
        .equals("books.data.0.title", "Al-Shifa")
        .equals("statusMeta.draft.color", "#f59e0b")
        .equals("statusMeta.published.group", "published")
        .has_count("assetStatuses.books", 7)
        .has_count("assetStatuses.manuscripts", 5)
        .has_count("assetStatuses.audios", 6)
        .has_count("assetStatuses.videos", 6)
        .has("recentActivities")
        .has("recentUsers")
        .has("manuscripts")
        .has("audios")
        .has("videos")
        .has("authors")
        .has("publishers")
        .has("deletions")
        .has("categories")
        .has("tags")
        .has("versions")
        .has("studioBooks")
        .has("studioManuscripts")
        .has("studioAudios")
        .has("studioVideos")
        .has("collections")
        .has("series")
        .has("topics");

    Ok(())
}

#[laravel::test]
async fn dashboard_is_forbidden_to_every_other_role(app: Application) -> laravel::Result<()> {
    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    let auditor = User::factory().with_role(UserRole::SystemAuditor).create().await?;

    app.get("/superadmin/dashboard")
        .acting_as(&editor)
        .await
        .assert_status(403);
    app.get("/superadmin/dashboard")
        .acting_as(&auditor)
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn dashboard_paginates_assets_from_the_shared_query_string(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    for index in 0..30 {
        Book::factory().titled(&format!("Book {index:02}")).create().await?;
    }

    app.get("/superadmin/dashboard?page=2")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.meta.total", 30)
        .equals("books.meta.per_page", 25)
        .equals("books.meta.current_page", 2)
        .equals("books.meta.last_page", 2)
        .equals("books.meta.from", 26)
        .equals("books.meta.to", 30)
        .has_count("books.data", 5);

    app.get("/superadmin/dashboard?per_page=10&page=2")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.meta.per_page", 10)
        .equals("books.meta.current_page", 2)
        .equals("books.meta.from", 11)
        .equals("books.meta.to", 20)
        .has_count("books.data", 10);

    Ok(())
}

#[laravel::test]
async fn dashboard_aggregates_every_cockpit_section(app: Application) -> laravel::Result<()> {
    use app::models::{Activity, Audio, Author, Category, Collection, Publisher, Series, Tag, Topic, Video};
    use laravel::db;

    let admin = User::factory().super_admin().create().await?;
    let book = Book::factory().titled("Al-Shifa").create().await?;
    Manuscript::factory().titled("Risala").create().await?;
    Audio::factory().titled("Lecture").create().await?;
    Video::factory().titled("Lesson").create().await?;
    Author::factory().named("Ibn Sina").create().await?;
    Publisher::factory().named("Dar al-Kutub").create().await?;
    Category::factory().named("Philosophy").create().await?;
    Tag::factory().named("Fiqh").create().await?;
    Collection::factory().named("Al-Maktaba").create().await?;
    Series::factory().titled("Silsila").create().await?;
    Topic::factory().named("Aqida").create().await?;

    Activity::factory()
        .by(&admin)
        .on_book(&book)
        .of_type("created")
        .described("Added a book")
        .create()
        .await?;

    db::table("versions")
        .insert(db::values! {
            id: laravel::str::Uuid::from_u128(7),
            versionable_type: "book",
            versionable_id: book.id,
        })
        .await?;

    // A soft-deleted book feeds both the trash list and the deletions KPI.
    let mut deleted = Book::factory().titled("Old edition").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    app.get("/superadmin/dashboard")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("manuscripts.meta.total", 1)
        .equals("manuscripts.data.0.title", "Risala")
        .equals("audios.meta.total", 1)
        .equals("videos.meta.total", 1)
        .equals("authors.meta.total", 1)
        .equals("publishers.meta.total", 1)
        .equals("recentActivities.0.type", "book")
        .equals("recentActivities.0.entity_title", "Al-Shifa")
        .equals("recentActivities.0.user_name", admin.name.as_str())
        .equals("recentUsers.0.email", admin.email.as_str())
        .equals("categories.0.name", "Philosophy")
        .equals("tags.0.name", "Fiqh")
        .equals("collections.0.name", "Al-Maktaba")
        .equals("series.0.title", "Silsila")
        .equals("topics.0.name", "Aqida")
        .equals("versions.0.title", "طبعة Al-Shifa")
        .equals("versions.0.versionable_title", "Al-Shifa")
        .equals("versions.0.versionable_type", "book")
        .equals("versions.0.publisher_name", "الأرشيف الموحد")
        .equals("deletions.0.title", "Old edition")
        .equals("stats.deletions", 1)
        .has_count("studioBooks", 1);

    Ok(())
}

#[laravel::test]
async fn dashboard_studio_lists_match_the_studio_counters(app: Application) -> laravel::Result<()> {
    use app::models::{Audio, BookStatus, ManuscriptStatus, MediaStatus, Video};

    let admin = User::factory().super_admin().create().await?;

    Book::factory().titled("Studio book").create().await?;
    let mut published_book = Book::factory().titled("Published book").create().await?;
    update!(published_book {
        status: BookStatus::Published
    })
    .await?;

    Manuscript::factory().titled("Studio manuscript").create().await?;
    let mut published_manuscript = Manuscript::factory().titled("Published manuscript").create().await?;
    update!(published_manuscript {
        status: ManuscriptStatus::Published
    })
    .await?;

    Audio::factory().titled("Studio audio").create().await?;
    let mut published_audio = Audio::factory().titled("Published audio").create().await?;
    update!(published_audio {
        status: MediaStatus::Published
    })
    .await?;

    Video::factory().titled("Studio video").create().await?;
    let mut published_video = Video::factory().titled("Published video").create().await?;
    update!(published_video {
        status: MediaStatus::Published
    })
    .await?;

    app.get("/superadmin/dashboard")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("stats.studio_books", 1)
        .equals("stats.studio_manuscripts", 1)
        .equals("stats.studio_audios", 1)
        .equals("stats.studio_videos", 1)
        .has_count("studioBooks", 1)
        .equals("studioBooks.0.title", "Studio book")
        .equals("studioManuscripts.meta.total", 1)
        .equals("studioManuscripts.data.0.title", "Studio manuscript")
        .equals("studioAudios.meta.total", 1)
        .equals("studioAudios.data.0.title", "Studio audio")
        .equals("studioVideos.meta.total", 1)
        .equals("studioVideos.data.0.title", "Studio video");

    Ok(())
}

#[laravel::test]
async fn dashboard_filters_each_asset_by_its_own_status(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    Book::factory().titled("Draft one").create().await?;
    let mut published = Book::factory().titled("Published one").create().await?;
    update!(published {
        status: app::models::BookStatus::Published
    })
    .await?;
    Manuscript::factory().titled("Draft manuscript").create().await?;

    app.get("/superadmin/dashboard?status=published")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.meta.total", 1)
        .equals("books.data.0.title", "Published one")
        .equals("manuscripts.meta.total", 0);

    Ok(())
}

/// Percent-encode a query value so the Arabic sort labels survive the request URI.
fn query_value(value: &str) -> String {
    value
        .bytes()
        .map(|byte| {
            if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
                char::from(byte).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect()
}

#[laravel::test]
async fn dashboard_asset_pages_share_the_paginator_envelope(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    Book::factory().titled("Envelope book").create().await?;

    let response = app.get("/superadmin/dashboard").acting_as(&admin).await;
    let page = response.assert_ok().assert_inertia();
    page.component("AdminDashboard/Index");

    for path in [
        "books",
        "manuscripts",
        "audios",
        "videos",
        "authors",
        "publishers",
        "studioManuscripts",
        "studioAudios",
        "studioVideos",
    ] {
        let asset = page
            .prop(path)
            .unwrap_or_else(|| panic!("`{path}` is missing from the page"));
        assert!(asset["data"].is_array(), "`{path}.data` should be an array");
        for key in ["total", "per_page", "current_page", "last_page", "from", "to"] {
            assert!(asset["meta"].get(key).is_some(), "`{path}.meta.{key}` is missing");
        }
    }

    for path in [
        "deletions",
        "categories",
        "tags",
        "versions",
        "studioBooks",
        "collections",
        "series",
        "topics",
        "recentUsers",
        "recentActivities",
    ] {
        let list = page
            .prop(path)
            .unwrap_or_else(|| panic!("`{path}` is missing from the page"));
        assert!(
            list.is_array(),
            "`{path}` should be a plain array, not a paginated object"
        );
    }

    Ok(())
}

#[laravel::test]
async fn dashboard_search_matches_books_by_title_author_and_isbn(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    Book::factory().titled("Kitab al-Shifa").create().await?;
    let mut by_author = Book::factory().titled("Minor work").create().await?;
    update!(by_author {
        author: Some("Avicenna".to_owned())
    })
    .await?;
    let mut by_isbn = Book::factory().titled("Another work").create().await?;
    update!(by_isbn {
        isbn: Some("978-1-4028-9462-6".to_owned())
    })
    .await?;

    for (term, title) in [
        ("Shifa", "Kitab al-Shifa"),
        ("Avicenna", "Minor work"),
        ("9462", "Another work"),
    ] {
        app.get(format!("/superadmin/dashboard?search={term}"))
            .acting_as(&admin)
            .await
            .assert_ok()
            .assert_inertia()
            .equals("books.meta.total", 1)
            .equals("books.data.0.title", title);
    }

    app.get("/superadmin/dashboard?search=Nothing")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.meta.total", 0)
        .has_count("books.data", 0);

    Ok(())
}

#[laravel::test]
async fn dashboard_search_matches_manuscripts_by_their_own_columns(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    Manuscript::factory().titled("Risala fi al-Hikma").create().await?;
    let mut by_scribe = Manuscript::factory().titled("Copy one").create().await?;
    update!(by_scribe {
        scribe: Some("Yaqut".to_owned())
    })
    .await?;
    let mut by_catalog = Manuscript::factory().titled("Copy two").create().await?;
    update!(by_catalog {
        catalog_number: Some("MS-441".to_owned())
    })
    .await?;
    let mut by_original = Manuscript::factory().titled("Copy three").create().await?;
    update!(by_original {
        original_title: Some("Kitab al-Asl".to_owned())
    })
    .await?;

    for (term, title) in [
        ("Hikma", "Risala fi al-Hikma"),
        ("Yaqut", "Copy one"),
        ("MS-441", "Copy two"),
        ("al-Asl", "Copy three"),
    ] {
        app.get(format!("/superadmin/dashboard?search={term}"))
            .acting_as(&admin)
            .await
            .assert_ok()
            .assert_inertia()
            .equals("manuscripts.meta.total", 1)
            .equals("manuscripts.data.0.title", title);
    }

    Ok(())
}

#[laravel::test]
async fn dashboard_search_matches_media_by_title_and_code(app: Application) -> laravel::Result<()> {
    use app::models::{Audio, Video};

    let admin = User::factory().super_admin().create().await?;
    Audio::factory().titled("Lecture on Fiqh").create().await?;
    let mut coded_audio = Audio::factory().titled("Second audio").create().await?;
    update!(coded_audio {
        code: Some("AUD-77".to_owned())
    })
    .await?;
    Video::factory().titled("Lesson on Aqida").create().await?;
    let mut coded_video = Video::factory().titled("Second video").create().await?;
    update!(coded_video {
        code: Some("VID-88".to_owned())
    })
    .await?;

    app.get("/superadmin/dashboard?search=Fiqh")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("audios.meta.total", 1)
        .equals("audios.data.0.title", "Lecture on Fiqh")
        .equals("videos.meta.total", 0);

    app.get("/superadmin/dashboard?search=Lesson")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("videos.meta.total", 1)
        .equals("videos.data.0.title", "Lesson on Aqida")
        .equals("audios.meta.total", 0);

    app.get("/superadmin/dashboard?search=AUD-77")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("audios.meta.total", 1)
        .equals("audios.data.0.title", "Second audio");

    app.get("/superadmin/dashboard?search=VID-88")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("videos.meta.total", 1)
        .equals("videos.data.0.title", "Second video");

    Ok(())
}

#[laravel::test]
async fn dashboard_search_matches_authors_by_name_and_bio(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    Author::factory().named("Ibn Sina").create().await?;
    let mut by_famous = Author::factory().named("Abu Nasr").create().await?;
    update!(by_famous {
        famous_name: "Al-Farabi".to_owned()
    })
    .await?;
    let mut by_bio = Author::factory().named("Al-Razi").create().await?;
    update!(by_bio {
        bio: Some("A physician of Rayy".to_owned())
    })
    .await?;

    for (term, name) in [("Sina", "Ibn Sina"), ("Farabi", "Abu Nasr"), ("Rayy", "Al-Razi")] {
        app.get(format!("/superadmin/dashboard?search={term}"))
            .acting_as(&admin)
            .await
            .assert_ok()
            .assert_inertia()
            .equals("authors.meta.total", 1)
            .equals("authors.data.0.name", name);
    }

    Ok(())
}

#[laravel::test]
async fn dashboard_search_matches_publishers_by_name(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    app::models::Publisher::factory().named("Dar al-Kutub").create().await?;
    app::models::Publisher::factory().named("Dar al-Sham").create().await?;

    app.get("/superadmin/dashboard?search=Kutub")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("publishers.meta.total", 1)
        .equals("publishers.data.0.name", "Dar al-Kutub");

    Ok(())
}

#[laravel::test]
async fn dashboard_category_filter_narrows_categorized_books_and_manuscripts(app: Application) -> laravel::Result<()> {
    use app::models::Category;

    let admin = User::factory().super_admin().create().await?;
    let philosophy = Category::factory().named("Philosophy").create().await?;
    let empty = Category::factory().named("Empty").create().await?;

    let book = Book::factory().titled("Categorized book").create().await?;
    book.categories().attach(&philosophy).await?;
    Book::factory().titled("Loose book").create().await?;
    let manuscript = Manuscript::factory().titled("Categorized manuscript").create().await?;
    manuscript.categories().attach(&philosophy).await?;
    Manuscript::factory().titled("Loose manuscript").create().await?;

    app.get(format!("/superadmin/dashboard?category={}", philosophy.id))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.meta.total", 1)
        .equals("books.data.0.title", "Categorized book")
        .equals("manuscripts.meta.total", 1)
        .equals("manuscripts.data.0.title", "Categorized manuscript");

    app.get(format!("/superadmin/dashboard?category={}", empty.id))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.meta.total", 0)
        .equals("manuscripts.meta.total", 0);

    Ok(())
}

#[laravel::test]
async fn dashboard_sorts_books_by_title_and_by_serial(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    Book::factory().titled("Beta").create().await?;
    Book::factory().titled("Alpha").create().await?;
    Book::factory().titled("Gamma").create().await?;

    app.get(format!("/superadmin/dashboard?sort={}", query_value("أبجدياً")))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.data.0.title", "Alpha")
        .equals("books.data.1.title", "Beta")
        .equals("books.data.2.title", "Gamma");

    // «الصفحات» orders by the serial number, newest (highest) first.
    app.get(format!("/superadmin/dashboard?sort={}", query_value("الصفحات")))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.data.0.title", "Gamma")
        .equals("books.data.1.title", "Alpha")
        .equals("books.data.2.title", "Beta");

    Ok(())
}

#[laravel::test]
async fn dashboard_sorts_authors_by_their_book_count(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let prolific = Author::factory().named("Prolific").create().await?;
    let moderate = Author::factory().named("Moderate").create().await?;
    Author::factory().named("Idle").create().await?;

    for _ in 0..2 {
        let book = Book::factory().create().await?;
        book.authors().attach(&prolific).await?;
    }
    let book = Book::factory().create().await?;
    book.authors().attach(&moderate).await?;

    app.get(format!("/superadmin/dashboard?sort={}", query_value("الكتب")))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("authors.meta.total", 3)
        .equals("authors.data.0.name", "Prolific")
        .equals("authors.data.1.name", "Moderate")
        .equals("authors.data.2.name", "Idle");

    Ok(())
}

#[laravel::test]
async fn dashboard_falls_back_to_newest_for_an_unknown_sort(app: Application) -> laravel::Result<()> {
    use laravel::time::ToSpan;

    let admin = User::factory().super_admin().create().await?;
    Book::factory().titled("Older").create().await?;
    app.travel(2.seconds());
    Book::factory().titled("Newer").create().await?;

    app.get("/superadmin/dashboard?sort=unknown")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.data.0.title", "Newer")
        .equals("books.data.1.title", "Older");

    Ok(())
}

#[laravel::test]
async fn dashboard_direction_without_sort_keeps_the_default_order(app: Application) -> laravel::Result<()> {
    use laravel::time::ToSpan;

    let admin = User::factory().super_admin().create().await?;
    Book::factory().titled("Older").create().await?;
    app.travel(2.seconds());
    Book::factory().titled("Newer").create().await?;

    app.get("/superadmin/dashboard?direction=asc")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.data.0.title", "Newer")
        .equals("books.data.1.title", "Older");

    Ok(())
}

#[laravel::test]
async fn dashboard_clamps_the_page_size_and_tolerates_pages_past_the_end(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    for index in 0..3 {
        Book::factory().titled(&format!("Book {index}")).create().await?;
    }

    app.get("/superadmin/dashboard?per_page=500")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.meta.per_page", 100)
        .equals("books.meta.total", 3)
        .equals("books.meta.last_page", 1)
        .has_count("books.data", 3);

    app.get("/superadmin/dashboard?page=99")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.meta.current_page", 99)
        .equals("books.meta.last_page", 1)
        .equals("books.meta.total", 3)
        .equals("books.meta.from", json!(null))
        .equals("books.meta.to", json!(null))
        .has_count("books.data", 0);

    Ok(())
}

#[laravel::test]
async fn dashboard_hides_soft_deleted_books_but_lists_them_in_deletions(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    Book::factory().titled("Visible").create().await?;
    let mut removed = Book::factory().titled("Removed").create().await?;
    update!(removed {
        deleted_at: laravel::now()
    })
    .await?;

    app.get("/superadmin/dashboard")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.meta.total", 1)
        .equals("books.data.0.title", "Visible")
        .has_count("books.data", 1)
        .equals("deletions.0.title", "Removed")
        .equals("stats.deletions", 1);

    Ok(())
}

#[laravel::test]
async fn dashboard_asset_urls_stay_relative_and_never_leak_paths(app: Application) -> laravel::Result<()> {
    use app::models::{Audio, Category, Collection, Publisher, Series, Video};

    let admin = User::factory().super_admin().create().await?;
    Book::factory().titled("Al-Shifa").create().await?;
    Manuscript::factory().titled("Risala").create().await?;
    Audio::factory().titled("Lecture").create().await?;
    Video::factory().titled("Lesson").create().await?;
    Author::factory().named("Ibn Sina").create().await?;
    Publisher::factory().named("Dar al-Kutub").create().await?;
    Collection::factory().named("Al-Maktaba").create().await?;
    Series::factory().titled("Silsila").create().await?;
    Category::factory().named("Philosophy").create().await?;
    let mut removed = Book::factory().titled("Old edition").create().await?;
    update!(removed {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/superadmin/dashboard").acting_as(&admin).await;
    let page = response.assert_ok().assert_inertia();

    for path in [
        "books.data.0.reader_url",
        "books.data.0.studio_url",
        "books.data.0.edit_url",
        "manuscripts.data.0.reader_url",
        "manuscripts.data.0.studio_url",
        "manuscripts.data.0.edit_url",
        "audios.data.0.player_url",
        "audios.data.0.studio_url",
        "audios.data.0.edit_url",
        "videos.data.0.player_url",
        "videos.data.0.studio_url",
        "videos.data.0.edit_url",
        "authors.data.0.profile_url",
        "authors.data.0.edit_url",
        "publishers.data.0.profile_url",
        "publishers.data.0.edit_url",
        "studioBooks.0.studio_url",
        "collections.0.show_url",
        "collections.0.edit_url",
        "series.0.show_url",
        "series.0.edit_url",
        "deletions.0.restore_url",
    ] {
        let url = page
            .prop(path)
            .and_then(|value| value.as_str())
            .unwrap_or_else(|| panic!("`{path}` should be a string URL"));
        assert!(url.starts_with('/'), "`{path}` should be app-relative, got `{url}`");
    }

    // The whole props payload must stay free of server filesystem paths.
    for (key, value) in &page.page().props {
        let text = value.to_string();
        assert!(!text.contains("/home/"), "`{key}` leaks an absolute filesystem path");
        assert!(
            !text.contains("\\\\"),
            "`{key}` leaks a Windows-style path separator: {text}"
        );
    }

    Ok(())
}
