use app::models::{Author, Book, Manuscript, User, UserRole};
use laravel::db;
use laravel::model::update;
use laravel::numeric::Decimal;
use laravel::str::Uuid;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;
use serde_json::json;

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
        .equals("versions.0.title", json!(null))
        .equals("versions.0.versionable_title", "Al-Shifa")
        .equals("versions.0.versionable_type", "book")
        .equals("versions.0.publisher_name", json!(null))
        .equals("versions.0.file_size_human", json!(null))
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
async fn dashboard_search_matches_media_by_title_and_event_code(app: Application) -> laravel::Result<()> {
    use app::models::{Audio, Video};

    let admin = User::factory().super_admin().create().await?;
    Audio::factory().titled("Lecture on Fiqh").create().await?;
    let mut coded_audio = Audio::factory().titled("Second audio").create().await?;
    update!(coded_audio {
        event_code: Some("AUD-77".to_owned())
    })
    .await?;
    Video::factory().titled("Lesson on Aqida").create().await?;
    let mut coded_video = Video::factory().titled("Second video").create().await?;
    update!(coded_video {
        event_code: Some("VID-88".to_owned())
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
async fn dashboard_sorts_manuscripts_and_media_by_copy_symbol(app: Application) -> laravel::Result<()> {
    use app::models::{Audio, Video};
    use laravel::time::ToSpan;

    let admin = User::factory().super_admin().create().await?;
    for symbol in ["C", "A", "B"] {
        Manuscript::factory()
            .titled(&format!("Manuscript {symbol}"))
            .with_copy_symbol(symbol)
            .create()
            .await?;
        Audio::factory()
            .titled(&format!("Audio {symbol}"))
            .with_copy_symbol(symbol)
            .create()
            .await?;
        Video::factory()
            .titled(&format!("Video {symbol}"))
            .with_copy_symbol(symbol)
            .create()
            .await?;
        app.travel(2.seconds());
    }

    let manuscript_sort = query_value("رمز النسخة");
    app.get(format!("/superadmin/dashboard?sort={manuscript_sort}"))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("manuscripts.meta.total", 3)
        .equals("manuscripts.data.0.copy_symbol", "A")
        .equals("manuscripts.data.1.copy_symbol", "B")
        .equals("manuscripts.data.2.copy_symbol", "C");

    let recording_sort = query_value("رمز التسجيل");
    app.get(format!("/superadmin/dashboard?sort={recording_sort}"))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("audios.meta.total", 3)
        .equals("audios.data.0.copy_symbol", "A")
        .equals("audios.data.1.copy_symbol", "B")
        .equals("audios.data.2.copy_symbol", "C")
        .equals("videos.meta.total", 3)
        .equals("videos.data.0.copy_symbol", "A")
        .equals("videos.data.1.copy_symbol", "B")
        .equals("videos.data.2.copy_symbol", "C");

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
    let category = Category::factory().named("Philosophy").create().await?;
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
        "categories.0.show_url",
        "categories.0.edit_url",
        "deletions.0.restore_url",
    ] {
        let url = page
            .prop(path)
            .and_then(|value| value.as_str())
            .unwrap_or_else(|| panic!("`{path}` should be a string URL"));
        assert!(url.starts_with('/'), "`{path}` should be app-relative, got `{url}`");
    }

    let expected_show = format!("/categories/{}", category.id);
    let expected_edit = format!("/categories/{}/edit", category.id);
    assert_eq!(
        page.prop("categories.0.show_url").and_then(|value| value.as_str()),
        Some(expected_show.as_str())
    );
    assert_eq!(
        page.prop("categories.0.edit_url").and_then(|value| value.as_str()),
        Some(expected_edit.as_str())
    );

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

#[laravel::test]
async fn dashboard_returns_null_for_every_missing_optional_value(app: Application) -> laravel::Result<()> {
    use app::models::{Audio, Collection, Publisher, Series, Video};

    let mut admin = User::factory().super_admin().create().await?;
    update!(admin {
        created_at: None::<Timestamp>
    })
    .await?;
    let _book = Book::factory().titled("Minimal book").create().await?;

    let mut manuscript = Manuscript::factory().titled("Minimal manuscript").create().await?;
    update!(manuscript {
        work_code: None::<String>,
        original_title: None::<String>,
        scribe: None::<String>,
        copy_date: None::<String>,
        century: None::<i32>,
        parts: None::<String>,
        width_cm: None::<Decimal>,
        height_cm: None::<Decimal>,
        lines_per_page: None::<i32>,
        script_type: None::<String>,
        repository: None::<String>,
        shelf_mark: None::<String>,
        collection_name: None::<String>,
        catalog_number: None::<String>,
        physical_condition: None::<String>,
        notes: None::<String>,
        description: None::<String>,
    })
    .await?;

    let mut audio = Audio::factory().titled("Minimal audio").create().await?;
    update!(audio {
        event_code: None::<String>,
        speaker: None::<String>,
        duration_ms: 0,
        format: "".to_owned(),
        bitrate: None::<i32>,
        sample_rate: None::<i32>,
        file_size_bytes: 0,
        description: None::<String>,
    })
    .await?;

    let mut video = Video::factory().titled("Minimal video").create().await?;
    update!(video {
        event_code: None::<String>,
        speaker: None::<String>,
        duration_ms: 0,
        format: "".to_owned(),
        bitrate: None::<i32>,
        file_size_bytes: 0,
        description: None::<String>,
    })
    .await?;

    let mut author = Author::factory().named("Minimal author").create().await?;
    update!(author {
        century_hijri: None::<i16>,
        birth_hijri_year: None::<i32>,
        death_hijri_year: None::<i32>,
        madhab: None::<String>,
        original_region: None::<String>,
        bio: None::<String>,
    })
    .await?;

    let mut publisher = Publisher::factory().named("Minimal publisher").create().await?;
    update!(publisher {
        country_code: None::<String>,
        city: None::<String>,
        establishment_year: None::<i32>,
        is_academic: false,
    })
    .await?;

    let mut collection = Collection::factory().named("Minimal collection").create().await?;
    update!(collection {
        description: None::<String>,
        user_id: None::<Uuid>,
    })
    .await?;

    let mut series = Series::factory().titled("Minimal series").create().await?;
    update!(series {
        description: None::<String>,
    })
    .await?;

    db::table("versions")
        .insert(db::values! {
            id: Uuid::from_u128(101),
            versionable_type: "book",
            versionable_id: Uuid::from_u128(102),
        })
        .await?;

    db::table("activities")
        .insert(db::values! {
            id: Uuid::from_u128(103),
            entity_type: "book",
            entity_id: Uuid::from_u128(104),
            activity_type: "created",
        })
        .await?;

    let mut removed = Book::factory().titled("Removed minimal").create().await?;
    update!(removed {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/superadmin/dashboard").acting_as(&admin).await;
    let page = response.assert_ok().assert_inertia();
    page.component("AdminDashboard/Index");

    for (path, _) in [
        ("books.data.0.author", "author"),
        ("books.data.0.isbn", "isbn"),
        ("books.data.0.description", "description"),
        ("manuscripts.data.0.work_code", "work_code"),
        ("manuscripts.data.0.copy_symbol", "copy_symbol"),
        ("manuscripts.data.0.original_title", "original_title"),
        ("manuscripts.data.0.author", "author"),
        ("manuscripts.data.0.scribe", "scribe"),
        ("manuscripts.data.0.copy_date", "copy_date"),
        ("manuscripts.data.0.century", "century"),
        ("manuscripts.data.0.parts_count", "parts_count"),
        ("manuscripts.data.0.dimensions", "dimensions"),
        ("manuscripts.data.0.lines_count", "lines_count"),
        ("manuscripts.data.0.script_type", "script_type"),
        ("manuscripts.data.0.source_library", "source_library"),
        ("manuscripts.data.0.shelf_number", "shelf_number"),
        ("manuscripts.data.0.condition", "condition"),
        ("manuscripts.data.0.notes", "notes"),
        ("manuscripts.data.0.description", "description"),
        ("audios.data.0.event_code", "event_code"),
        ("audios.data.0.copy_symbol", "copy_symbol"),
        ("audios.data.0.author", "author"),
        ("audios.data.0.duration", "duration"),
        ("audios.data.0.format", "format"),
        ("audios.data.0.bitrate", "bitrate"),
        ("audios.data.0.sample_rate", "sample_rate"),
        ("audios.data.0.file_size", "file_size"),
        ("audios.data.0.description", "description"),
        ("videos.data.0.event_code", "event_code"),
        ("videos.data.0.copy_symbol", "copy_symbol"),
        ("videos.data.0.author", "author"),
        ("videos.data.0.duration", "duration"),
        ("videos.data.0.format", "format"),
        ("videos.data.0.file_size", "file_size"),
        ("videos.data.0.description", "description"),
        ("authors.data.0.century_lived", "century_lived"),
        ("authors.data.0.lifespan", "lifespan"),
        ("authors.data.0.original_region", "original_region"),
        ("authors.data.0.madhab", "madhab"),
        ("authors.data.0.bio", "bio"),
        ("publishers.data.0.country", "country"),
        ("publishers.data.0.established_year", "established_year"),
        ("versions.0.title", "title"),
        ("versions.0.versionable_title", "versionable_title"),
        ("versions.0.versionable_slug", "versionable_slug"),
        ("versions.0.publisher_name", "publisher_name"),
        ("versions.0.file_size_human", "file_size_human"),
        ("studioBooks.0.author", "author"),
        ("studioBooks.0.current_node", "current_node"),
        ("studioBooks.0.editor_name", "editor_name"),
        ("collections.0.description", "description"),
        ("collections.0.user_name", "user_name"),
        ("series.0.description", "description"),
        ("recentActivities.0.description", "description"),
        ("recentActivities.0.entity_title", "entity_title"),
        ("recentActivities.0.user_name", "user_name"),
        ("recentActivities.0.user_avatar_char", "user_avatar_char"),
        ("recentUsers.0.created_at", "created_at"),
    ] {
        page.equals(path, json!(null));
    }

    page.equals("manuscripts.data.0.db.copy_symbol", json!(null))
        .equals("audios.data.0.db.copy_symbol", json!(null))
        .equals("videos.data.0.db.copy_symbol", json!(null))
        .equals("publishers.data.0.is_academic", false)
        .equals("publishers.data.0.versions_count", 0)
        .equals("versions.0.format", "PDF")
        .equals("versions.0.edition_number", 1)
        .equals("versions.0.versionable_type", "book")
        .equals("authors.data.0.books_count", 0)
        .equals("collections.0.is_public", false)
        .equals("collections.0.entities_count", 0)
        .equals("series.0.books_count", 0)
        .equals("deletions.0.title", "Removed minimal")
        .equals("deletions.0.deleted_at_human", "منذ لحظات")
        .equals("deletions.0.days_remaining", "باقي 30 يوماً");

    for path in [
        "books.data.0.author_slug",
        "manuscripts.data.0.copyist",
        "manuscripts.data.0.files",
        "audios.data.0.files",
        "videos.data.0.files",
        "authors.data.0.works_count",
        "authors.data.0.tag",
        "publishers.data.0.status",
        "publishers.data.0.publications_count",
        "publishers.data.0.description",
        "studioBooks.0.progress_percent",
        "deletions.0.type_chip",
    ] {
        page.missing(path);
    }

    let mut rows = String::new();
    for path in [
        "books.data.0",
        "manuscripts.data.0",
        "audios.data.0",
        "videos.data.0",
        "authors.data.0",
        "publishers.data.0",
        "versions.0",
        "studioBooks.0",
        "collections.0",
        "series.0",
        "recentActivities.0",
        "recentUsers.0",
    ] {
        let row = page
            .prop(path)
            .unwrap_or_else(|| panic!("`{path}` is missing from the page"));
        rows.push_str(&row.to_string());
    }

    for fabricated in [
        "28 × 20 سم",
        "95 MB",
        "ممتازة 95%",
        "1.4 GB",
        "150 مطبوعة",
        "ناشر معتمد",
        "فريق التحقيق",
        "الباب الأول: المقدمة",
        "القرن 8 هـ",
        "عصر متقدم",
        "مجتهد",
        "بيروت - لبنان",
        "الأرشيف الموحد",
        "غير محدد",
        "مؤلف تراثي",
        "مدير النظام",
        "الآن",
        "مؤخراً",
        "المشرف العام",
        "MS-",
        "AUD-",
        "VID-",
    ] {
        assert!(
            !rows.contains(fabricated),
            "fabricated fallback `{fabricated}` leaked into the payload: {rows}"
        );
    }

    Ok(())
}

#[laravel::test]
async fn dashboard_maps_real_asset_columns_and_derived_values(app: Application) -> laravel::Result<()> {
    use app::models::{Activity, Audio, Collection, ContentNode, Publisher, Series, StudioEntityType, Video};
    use laravel::time::ToSpan;

    let mut admin = User::factory().super_admin().create().await?;
    update!(admin {
        created_at: Some(laravel::now())
    })
    .await?;

    let book = Book::factory().titled("Real book").create().await?;
    let mut book = book;
    update!(book {
        author: Some("Avicenna".to_owned()),
        isbn: Some("978-1-4028-9462-6".to_owned()),
        description: Some("A real description".to_owned()),
        cover_path: Some("covers/real.jpg".to_owned()),
        file_path: None::<String>,
    })
    .await?;

    let mut manuscript = Manuscript::factory().titled("Real manuscript").create().await?;
    update!(manuscript {
        work_code: Some("MS-REAL".to_owned()),
        copy_symbol: Some("أ".to_owned()),
        original_title: Some("Original title".to_owned()),
        scribe: Some("Real scribe".to_owned()),
        copy_date: Some("812 هـ".to_owned()),
        century: Some(9),
        parts: Some("3".to_owned()),
        width_cm: Some("24.50".parse::<Decimal>().expect("decimal")),
        height_cm: Some("32".parse::<Decimal>().expect("decimal")),
        lines_per_page: Some(25),
        script_type: Some("نسخ".to_owned()),
        repository: Some("المكتبة الوطنية".to_owned()),
        catalog_number: Some("CAT-4".to_owned()),
        shelf_mark: Some("SHELF-9".to_owned()),
        collection_name: Some("مجموعة".to_owned()),
        physical_condition: Some("جيدة".to_owned()),
        notes: Some("ملاحظة".to_owned()),
        description: Some("وصف".to_owned()),
    })
    .await?;

    let mut audio = Audio::factory().titled("Real audio").create().await?;
    update!(audio {
        event_code: Some("AUD-REAL".to_owned()),
        copy_symbol: Some("ب".to_owned()),
        speaker: Some("Speaker A".to_owned()),
        duration_ms: 3_723_000,
        format: "wav".to_owned(),
        bitrate: Some(192),
        sample_rate: Some(48_000),
        file_size_bytes: 2_097_152,
        description: Some("Audio description".to_owned()),
    })
    .await?;

    let mut video = Video::factory().titled("Real video").create().await?;
    update!(video {
        event_code: Some("VID-REAL".to_owned()),
        copy_symbol: Some("ج".to_owned()),
        speaker: None::<String>,
        duration_ms: 4_500_000,
        format: "mkv".to_owned(),
        bitrate: Some(3_000),
        file_size_bytes: 10_485_760,
        description: Some("Video description".to_owned()),
    })
    .await?;

    let mut author = Author::factory().named("Real author").create().await?;
    update!(author {
        century_hijri: Some(8),
        birth_hijri_year: Some(150),
        death_hijri_year: Some(250),
        madhab: Some("حنفي".to_owned()),
        original_region: Some("بخارى".to_owned()),
        bio: Some("Real biography".to_owned()),
    })
    .await?;

    book.authors().attach(&author).await?;
    manuscript.authors().attach(&author).await?;
    video.authors().attach(&author).await?;

    let mut publisher = Publisher::factory().named("Real publisher").create().await?;
    update!(publisher {
        country_code: Some("SA".to_owned()),
        city: Some("الرياض".to_owned()),
        establishment_year: Some(1984),
        is_academic: true,
    })
    .await?;

    db::table("versions")
        .insert(db::values! {
            id: Uuid::from_u128(7_001),
            versionable_type: "book",
            versionable_id: book.id,
            title: Some("طبعة الكتاب".to_owned()),
            edition_number: 2,
            publisher_id: Some(publisher.id),
            format: "pdf",
            file_size_bytes: 5_242_880_i64,
        })
        .await?;
    db::table("versions")
        .insert(db::values! {
            id: Uuid::from_u128(7_002),
            versionable_type: "manuscript",
            versionable_id: manuscript.id,
            title: Some("طبعة المخطوط".to_owned()),
            edition_number: 3,
            publisher_id: Some(publisher.id),
            format: "pdf",
            file_size_bytes: 1_048_576_i64,
        })
        .await?;
    db::table("versions")
        .insert(db::values! {
            id: Uuid::from_u128(7_003),
            versionable_type: "book",
            versionable_id: book.id,
            title: Some("محذوفة".to_owned()),
            publisher_id: Some(publisher.id),
            deleted_at: Some(laravel::now()),
        })
        .await?;

    let mut collection = Collection::factory().named("Real collection").create().await?;
    update!(collection {
        description: Some("Collection description".to_owned()),
        user_id: Some(admin.id),
        is_public: true,
    })
    .await?;

    let mut series = Series::factory().titled("Real series").create().await?;
    update!(series {
        description: Some("Series description".to_owned()),
    })
    .await?;

    Activity::factory()
        .by(&admin)
        .on_book(&book)
        .of_type("created")
        .described("Added a real book")
        .create()
        .await?;

    let old_node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("عقدة قديمة")
        .create()
        .await?;
    let _ = old_node;
    app.travel(2.seconds());
    let mut newer_node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("العقدة الحقيقية")
        .create()
        .await?;
    update!(newer_node {
        last_editor_id: Some(admin.id)
    })
    .await?;
    app.travel(2.seconds());
    let mut deleted_node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("عقدة محذوفة")
        .create()
        .await?;
    update!(deleted_node {
        last_editor_id: Some(admin.id),
        deleted_at: Some(laravel::now()),
    })
    .await?;

    let response = app.get("/superadmin/dashboard").acting_as(&admin).await;
    let page = response.assert_ok().assert_inertia();

    page.equals("books.data.0.title", "Real book")
        .equals("books.data.0.author", "Avicenna")
        .equals("books.data.0.isbn", "978-1-4028-9462-6")
        .equals("books.data.0.description", "A real description")
        .equals("books.data.0.has_cover", true)
        .equals("books.data.0.has_file", true)
        .equals("books.data.0.reader_url", format!("/books/{}/reader", book.slug));

    page.equals("manuscripts.data.0.title", "Real manuscript")
        .equals("manuscripts.data.0.work_code", "MS-REAL")
        .equals("manuscripts.data.0.copy_symbol", "أ")
        .equals("manuscripts.data.0.original_title", "Original title")
        .equals("manuscripts.data.0.author", "Real author")
        .equals("manuscripts.data.0.scribe", "Real scribe")
        .equals("manuscripts.data.0.copy_date", "812 هـ")
        .equals("manuscripts.data.0.century", "القرن 9هـ")
        .equals("manuscripts.data.0.parts_count", "3 أجزاء")
        .equals("manuscripts.data.0.dimensions", "24.5 × 32 سم")
        .equals("manuscripts.data.0.lines_count", "25 سطر")
        .equals("manuscripts.data.0.script_type", "نسخ")
        .equals("manuscripts.data.0.source_library", "المكتبة الوطنية")
        .equals("manuscripts.data.0.shelf_number", "CAT-4")
        .equals("manuscripts.data.0.condition", "جيدة")
        .equals("manuscripts.data.0.notes", "ملاحظة")
        .equals("manuscripts.data.0.description", "وصف");

    page.equals("audios.data.0.title", "Real audio")
        .equals("audios.data.0.event_code", "AUD-REAL")
        .equals("audios.data.0.copy_symbol", "ب")
        .equals("audios.data.0.author", "Speaker A")
        .equals("audios.data.0.duration", "01:02:03")
        .equals("audios.data.0.format", "WAV")
        .equals("audios.data.0.bitrate", "192 kbps")
        .equals("audios.data.0.sample_rate", "48000 Hz")
        .equals("audios.data.0.file_size", "2.0 MB")
        .equals("audios.data.0.description", "Audio description");

    page.equals("videos.data.0.title", "Real video")
        .equals("videos.data.0.event_code", "VID-REAL")
        .equals("videos.data.0.copy_symbol", "ج")
        .equals("videos.data.0.author", "Real author")
        .equals("videos.data.0.duration", "01:15:00")
        .equals("videos.data.0.format", "MKV")
        .equals("videos.data.0.file_size", "10.0 MB")
        .equals("videos.data.0.description", "Video description");

    page.equals("authors.data.0.name", "Real author")
        .equals("authors.data.0.century_lived", "القرن 8 هـ")
        .equals("authors.data.0.lifespan", "150 - 250 هـ")
        .equals("authors.data.0.madhab", "حنفي")
        .equals("authors.data.0.original_region", "بخارى")
        .equals("authors.data.0.bio", "Real biography")
        .equals("authors.data.0.books_count", 1);

    page.equals("publishers.data.0.name", "Real publisher")
        .equals("publishers.data.0.country", "SA")
        .equals("publishers.data.0.established_year", 1984)
        .equals("publishers.data.0.is_academic", true)
        .equals("publishers.data.0.versions_count", 2);

    page.equals("versions.0.title", "طبعة المخطوط")
        .equals("versions.0.edition_number", 3)
        .equals("versions.0.versionable_title", "Real manuscript")
        .equals("versions.0.versionable_slug", manuscript.slug.as_str())
        .equals("versions.0.versionable_type", "manuscript")
        .equals("versions.0.publisher_name", "Real publisher")
        .equals("versions.0.format", "PDF")
        .equals("versions.0.file_size_human", "1.0 MB")
        .has_count("versions", 2);

    page.equals("studioBooks.0.title", "Real book")
        .equals("studioBooks.0.author", "Avicenna")
        .equals("studioBooks.0.current_node", "العقدة الحقيقية")
        .equals("studioBooks.0.editor_name", admin.name.as_str())
        .missing("studioBooks.0.progress_percent");

    page.equals("collections.0.name", "Real collection")
        .equals("collections.0.description", "Collection description")
        .equals("collections.0.user_name", admin.name.as_str())
        .equals("collections.0.is_public", true);

    page.equals("series.0.title", "Real series")
        .equals("series.0.description", "Series description");

    page.equals("recentActivities.0.entity_title", "Real book")
        .equals("recentActivities.0.user_name", admin.name.as_str())
        .equals(
            "recentActivities.0.user_avatar_char",
            admin.name.chars().next().expect("admin name").to_string(),
        )
        .equals("recentActivities.0.description", "Added a real book")
        .equals("recentActivities.0.activity_type", "created");

    page.equals("recentUsers.0.email", admin.email.as_str())
        .equals("recentUsers.0.created_at", "منذ لحظات");

    update!(author {
        birth_hijri_year: None::<i32>
    })
    .await?;
    let response = app.get("/superadmin/dashboard").acting_as(&admin).await;
    let page = response.assert_ok().assert_inertia();
    page.equals("authors.data.0.lifespan", "توفي 250 هـ");

    Ok(())
}

#[laravel::test]
async fn dashboard_manuscript_falls_back_to_collection_and_shelf_mark(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let mut manuscript = Manuscript::factory().titled("Fallback manuscript").create().await?;
    update!(manuscript {
        width_cm: Some("24".parse::<Decimal>().expect("decimal")),
        height_cm: None::<Decimal>,
        repository: None::<String>,
        collection_name: Some("Fallback collection".to_owned()),
        catalog_number: None::<String>,
        shelf_mark: Some("FALLBACK-SHELF".to_owned()),
    })
    .await?;

    app.get("/superadmin/dashboard")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("manuscripts.data.0.dimensions", json!(null))
        .equals("manuscripts.data.0.source_library", "Fallback collection")
        .equals("manuscripts.data.0.shelf_number", "FALLBACK-SHELF");

    Ok(())
}

#[laravel::test]
async fn dashboard_deletions_derive_remaining_days_from_the_retention_window(app: Application) -> laravel::Result<()> {
    use laravel::time::ToSpan;

    let admin = User::factory().super_admin().create().await?;
    let mut book = Book::factory().titled("Deleted book").create().await?;
    update!(book {
        deleted_at: laravel::now()
    })
    .await?;

    app.travel(5.days());

    app.get("/superadmin/dashboard")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("deletions.0.title", "Deleted book")
        .equals("deletions.0.deleted_at_human", "منذ 5 أيام")
        .equals("deletions.0.days_remaining", "باقي 25 يوماً");

    Ok(())
}

#[laravel::test]
async fn dashboard_rows_expose_every_database_column_without_secrets(app: Application) -> laravel::Result<()> {
    use app::models::{Activity, Audio, Category, Collection, Publisher, Series, Tag, Topic, Version, Video};

    let admin = User::factory().super_admin().create().await?;

    let mut book = Book::factory().titled("Db book").create().await?;
    update!(book {
        canonical_urn: Some("urn:book:db".to_owned()),
        subtitle: Some("Subtitle raw".to_owned()),
        original_title: Some("Original raw".to_owned()),
        abstract_text: Some("Abstract raw".to_owned()),
        ddc_number: Some("123.45".to_owned()),
        metadata: json!({ "page": 12 }),
        is_featured: true,
    })
    .await?;

    let mut manuscript = Manuscript::factory().titled("Db manuscript").create().await?;
    update!(manuscript {
        canonical_urn: Some("urn:manuscript:db".to_owned()),
        copy_symbol: Some("أ".to_owned()),
        width_cm: Some("24.50".parse::<Decimal>().expect("decimal")),
        height_cm: Some("32".parse::<Decimal>().expect("decimal")),
        incipit: Some("Incipit raw".to_owned()),
        physical_condition: Some("جيدة".to_owned()),
    })
    .await?;

    let mut audio = Audio::factory().titled("Db audio").create().await?;
    update!(audio {
        canonical_urn: Some("urn:audio:db".to_owned()),
        copy_symbol: Some("ب".to_owned()),
        format: "wav".to_owned(),
        bitrate: Some(192),
        sample_rate: Some(48_000),
        file_size_bytes: 2_097_152,
    })
    .await?;

    let mut video = Video::factory().titled("Db video").create().await?;
    update!(video {
        canonical_urn: Some("urn:video:db".to_owned()),
        copy_symbol: Some("ج".to_owned()),
        format: "mkv".to_owned(),
        resolution: Some("1080p".to_owned()),
        video_codec: Some("h264".to_owned()),
        file_size_bytes: 10_485_760,
    })
    .await?;

    let mut author = Author::factory().named("Db author").create().await?;
    update!(author {
        canonical_urn: Some("urn:author:db".to_owned()),
        kunya: Some("أبو علي".to_owned()),
        nisba: Some("البخاري".to_owned()),
    })
    .await?;

    let mut publisher = Publisher::factory().named("Db publisher").create().await?;
    update!(publisher {
        canonical_urn: Some("urn:publisher:db".to_owned()),
        country_code: Some("SA".to_owned()),
        website_url: Some("https://example.test".to_owned()),
        logo_path: Some("logos/pub.png".to_owned()),
    })
    .await?;

    Version::factory()
        .of_book(&book)
        .published_by(&publisher)
        .with_edition(2)
        .with_format("epub")
        .with_file_size(4_194_304)
        .create()
        .await?;

    let mut category = Category::factory().named("Db category").create().await?;
    update!(category {
        description: Some("Category raw".to_owned()),
        icon: Some("folder".to_owned()),
        color: Some("#123456".to_owned()),
    })
    .await?;
    let mut tag = Tag::factory().named("Db tag").create().await?;
    update!(tag {
        tag_type: "topic".to_owned()
    })
    .await?;
    let mut collection = Collection::factory().named("Db collection").create().await?;
    update!(collection {
        slug: Some("db-collection".to_owned()),
        description: Some("Collection raw".to_owned()),
        is_public: true,
        user_id: Some(admin.id),
    })
    .await?;
    let mut series = Series::factory().titled("Db series").create().await?;
    update!(series {
        slug: Some("db-series".to_owned()),
        description: Some("Series raw".to_owned()),
        order_column: 3,
    })
    .await?;
    let mut topic = Topic::factory().named("Db topic").create().await?;
    update!(topic {
        description: Some("Topic raw".to_owned())
    })
    .await?;

    Activity::factory()
        .by(&admin)
        .on_book(&book)
        .of_type("created")
        .described("Db activity")
        .create()
        .await?;

    let response = app.get("/superadmin/dashboard").acting_as(&admin).await;
    let page = response.assert_ok().assert_inertia();

    for (path, table) in [
        ("books.data.0", "books"),
        ("manuscripts.data.0", "manuscripts"),
        ("audios.data.0", "audios"),
        ("videos.data.0", "videos"),
        ("authors.data.0", "authors"),
        ("publishers.data.0", "publishers"),
        ("versions.0", "versions"),
        ("collections.0", "collections"),
        ("series.0", "series"),
        ("topics.0", "topics"),
        ("tags.0", "tags"),
        ("categories.0", "categories"),
        ("recentUsers.0", "users"),
        ("recentActivities.0", "activities"),
        ("studioBooks.0", "books"),
    ] {
        let db_map = page
            .prop(&format!("{path}.db"))
            .and_then(|value| value.as_object())
            .unwrap_or_else(|| panic!("`{path}.db` should be an object"));
        let mut expected: Vec<String> = db::query!(
            "SELECT column_name FROM information_schema.columns \
             WHERE table_schema = 'public' AND table_name = {table} ORDER BY ordinal_position"
        )
        .select_as::<String>()
        .await?;
        if table == "users" {
            expected.retain(|column| column != "password" && column != "remember_token");
        }
        let mut actual: Vec<String> = db_map.keys().cloned().collect();
        expected.sort();
        actual.sort();
        assert_eq!(actual, expected, "`{path}.db` must expose every `{table}` column");
    }

    let user_db = page.prop("recentUsers.0.db").unwrap().as_object().unwrap();
    assert!(!user_db.contains_key("password"));
    assert!(!user_db.contains_key("remember_token"));

    page.equals("books.data.0.db.canonical_urn", "urn:book:db")
        .equals("books.data.0.db.subtitle", "Subtitle raw")
        .equals("books.data.0.db.original_title", "Original raw")
        .equals("books.data.0.db.abstract", "Abstract raw")
        .equals("books.data.0.db.ddc_number", "123.45")
        .equals("books.data.0.db.metadata.page", 12)
        .equals("books.data.0.db.is_featured", true)
        .equals("manuscripts.data.0.db.canonical_urn", "urn:manuscript:db")
        .equals("manuscripts.data.0.db.copy_symbol", "أ")
        .equals("manuscripts.data.0.db.incipit", "Incipit raw")
        .equals("manuscripts.data.0.db.physical_condition", "جيدة")
        .equals("audios.data.0.db.canonical_urn", "urn:audio:db")
        .equals("audios.data.0.db.copy_symbol", "ب")
        .equals("audios.data.0.db.format", "wav")
        .equals("audios.data.0.format", "WAV")
        .equals("audios.data.0.db.bitrate", 192)
        .equals("audios.data.0.db.sample_rate", 48_000)
        .equals("audios.data.0.db.file_size_bytes", 2_097_152)
        .equals("videos.data.0.db.format", "mkv")
        .equals("videos.data.0.db.copy_symbol", "ج")
        .equals("videos.data.0.db.resolution", "1080p")
        .equals("videos.data.0.db.video_codec", "h264")
        .equals("authors.data.0.db.kunya", "أبو علي")
        .equals("authors.data.0.db.nisba", "البخاري")
        .equals("publishers.data.0.db.website_url", "https://example.test")
        .equals("publishers.data.0.db.logo_path", "logos/pub.png")
        .equals("publishers.data.0.db.country_code", "SA")
        .equals("versions.0.db.format", "epub")
        .equals("versions.0.format", "EPUB")
        .equals("versions.0.db.edition_number", 2)
        .equals("versions.0.db.file_size_bytes", 4_194_304)
        .equals("collections.0.db.slug", "db-collection")
        .equals("collections.0.db.is_public", true)
        .equals("collections.0.db.user_id", admin.id.to_string())
        .equals("series.0.db.description", "Series raw")
        .equals("series.0.db.order_column", 3)
        .equals("topics.0.db.description", "Topic raw")
        .equals("tags.0.db.type", "topic")
        .equals("categories.0.db.description", "Category raw")
        .equals("categories.0.db.color", "#123456")
        .equals("recentUsers.0.db.email", admin.email.as_str())
        .equals("recentUsers.0.db.is_active", true)
        .equals("recentActivities.0.db.description", "Db activity")
        .equals("recentActivities.0.db.activity_type", "created")
        .equals("recentActivities.0.db.entity_type", "book")
        .equals("recentActivities.0.db.entity_id", book.id.to_string());

    assert!(page.prop("categories.0.db.path").is_some());
    assert!(page.prop("topics.0.db.path").is_some());

    Ok(())
}
