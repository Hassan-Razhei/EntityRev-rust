use app::models::{Book, Manuscript, User, UserRole};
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
