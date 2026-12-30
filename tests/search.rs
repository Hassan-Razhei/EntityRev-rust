use app::models::{
    Activity, Audio, Author, Book, Booker, Category, Collection, Comment, Deletion, Language, Manuscript, Note,
    Publisher, Series, Shelf, Tag, Topic, User, UserRole, Video,
};
use laravel::model::update;
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_search(app: Application) {
    app.get("/search").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn the_search_matches_every_group_and_hides_deleted_rows(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let book = Book::factory().titled("Rust in the Archive").create().await?;
    Manuscript::factory().titled("Rust Manuscript").create().await?;
    Audio::factory().titled("Rust Audio").create().await?;
    Video::factory().titled("Rust Video").create().await?;
    Author::factory().named("Rust Author").create().await?;
    Publisher::factory().named("Rust Publisher").create().await?;
    Booker::factory().named("Rust Booker").create().await?;
    Category::factory().named("Rust Category").create().await?;
    Topic::factory().named("Rust Topic").create().await?;
    Series::factory().titled("Rust Series").create().await?;
    Collection::factory().named("Rust Collection").create().await?;
    Tag::factory().named("Rust Tag").create().await?;
    Language::factory().named("Rust Language").create().await?;
    Shelf::factory().named("Rust Shelf").create().await?;
    Comment::factory()
        .on_book(&book)
        .with_content("Rust Comment")
        .create()
        .await?;
    Note::factory()
        .on_book(&book)
        .with_content("Rust Note")
        .public()
        .create()
        .await?;
    let mut deleted = Book::factory().titled("Rust Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/search?q=Rust").acting_as(&user).await;

    response
        .assert_ok()
        .assert_inertia()
        .component("Search/Index")
        .equals("term", "Rust")
        .equals("results.books.0.title", "Rust in the Archive")
        .equals("results.manuscripts.0.title", "Rust Manuscript")
        .equals("results.audios.0.title", "Rust Audio")
        .equals("results.videos.0.title", "Rust Video")
        .equals("results.authors.0.title", "Rust Author")
        .equals("results.publishers.0.title", "Rust Publisher")
        .equals("results.bookers.0.title", "Rust Booker")
        .equals("results.categories.0.title", "Rust Category")
        .equals("results.topics.0.title", "Rust Topic")
        .equals("results.series.0.title", "Rust Series")
        .equals("results.collections.0.title", "Rust Collection")
        .equals("results.tags.0.title", "Rust Tag")
        .equals("results.languages.0.title", "Rust Language")
        .equals("results.shelves.0.title", "Rust Shelf")
        .equals("results.comments.0.title", "Rust Comment")
        .equals("results.notes.0.title", "Rust Note")
        .equals("totals.books", 1)
        .equals("totals.manuscripts", 1)
        .equals("totals.audios", 1)
        .equals("totals.videos", 1)
        .equals("totals.authors", 1)
        .equals("totals.publishers", 1)
        .equals("totals.bookers", 1)
        .equals("totals.categories", 1)
        .equals("totals.topics", 1)
        .equals("totals.series", 1)
        .equals("totals.collections", 1)
        .equals("totals.tags", 1)
        .equals("totals.languages", 1)
        .equals("totals.shelves", 1)
        .equals("totals.comments", 1)
        .equals("totals.notes", 1)
        .equals("totals.activities", 0)
        .equals("totals.deletions", 0)
        .equals("validation_error", json!(null))
        .missing("results.books.1");

    Ok(())
}

#[laravel::test]
async fn deleted_catalog_entities_and_interactions_are_hidden_from_search(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let mut publisher = Publisher::factory().named("Zeta Publisher").create().await?;
    let mut booker = Booker::factory().named("Zeta Booker").create().await?;
    let mut category = Category::factory().named("Zeta Category").create().await?;
    let mut topic = Topic::factory().named("Zeta Topic").create().await?;
    let mut collection = Collection::factory().named("Zeta Collection").create().await?;
    let mut comment = Comment::factory().with_content("Zeta Comment").create().await?;
    let mut note = Note::factory().with_content("Zeta Note").public().create().await?;
    update!(publisher {
        deleted_at: laravel::now()
    })
    .await?;
    update!(booker {
        deleted_at: laravel::now()
    })
    .await?;
    update!(category {
        deleted_at: laravel::now()
    })
    .await?;
    update!(topic {
        deleted_at: laravel::now()
    })
    .await?;
    update!(collection {
        deleted_at: laravel::now()
    })
    .await?;
    update!(comment {
        deleted_at: laravel::now()
    })
    .await?;
    update!(note {
        deleted_at: laravel::now()
    })
    .await?;

    app.get("/search?q=Zeta")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Search/Index")
        .equals("totals.publishers", 0)
        .equals("totals.bookers", 0)
        .equals("totals.categories", 0)
        .equals("totals.topics", 0)
        .equals("totals.collections", 0)
        .equals("totals.comments", 0)
        .equals("totals.notes", 0)
        .missing("results.publishers.0")
        .missing("results.bookers.0")
        .missing("results.categories.0")
        .missing("results.topics.0")
        .missing("results.collections.0")
        .missing("results.comments.0")
        .missing("results.notes.0");

    Ok(())
}

#[laravel::test]
async fn comment_and_note_search_respects_audience_rules(app: Application) -> laravel::Result<()> {
    let owner = User::factory().with_role(UserRole::Researcher).create().await?;
    let other = User::factory().with_role(UserRole::Researcher).create().await?;
    let admin = User::factory().super_admin().create().await?;
    let book = Book::factory().create().await?;
    Note::factory()
        .written_by(&owner)
        .on_book(&book)
        .with_content("Omega Secret")
        .private()
        .create()
        .await?;
    let mut comment = Comment::factory()
        .written_by(&owner)
        .on_book(&book)
        .with_content("Omega Internal")
        .create()
        .await?;
    update!(comment { is_internal: true }).await?;

    app.get("/search?q=Omega")
        .acting_as(&other)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("totals.comments", 0)
        .equals("totals.notes", 0)
        .missing("results.comments.0")
        .missing("results.notes.0");

    app.get("/search?q=Omega")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("totals.comments", 0)
        .equals("totals.notes", 1)
        .equals("results.notes.0.title", "Omega Secret");

    app.get("/search?q=Omega")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("totals.comments", 1)
        .equals("totals.notes", 1)
        .equals("results.comments.0.title", "Omega Internal")
        .equals("results.notes.0.title", "Omega Secret");

    Ok(())
}

#[laravel::test]
async fn search_hides_comments_and_notes_on_restricted_entities_without_clearance(
    app: Application,
) -> laravel::Result<()> {
    let mut book = Book::factory().create().await?;
    update!(book { is_restricted: true }).await?;
    Comment::factory()
        .on_book(&book)
        .with_content("Sigma Comment")
        .create()
        .await?;
    Note::factory()
        .on_book(&book)
        .with_content("Sigma Note")
        .public()
        .create()
        .await?;

    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    app.get("/search?q=Sigma")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("totals.comments", 0)
        .equals("totals.notes", 0)
        .missing("results.comments.0")
        .missing("results.notes.0");

    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    app.get("/search?q=Sigma")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("totals.comments", 1)
        .equals("totals.notes", 1)
        .equals("results.comments.0.title", "Sigma Comment")
        .equals("results.notes.0.title", "Sigma Note");

    Ok(())
}

#[laravel::test]
async fn audit_entries_only_appear_for_auditors(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let admin = User::factory().super_admin().create().await?;
    Activity::factory().described("Theta Activity").create().await?;
    Deletion::factory().reasoned("Theta Deletion").create().await?;

    app.get("/search?q=Theta")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("totals.activities", 0)
        .equals("totals.deletions", 0)
        .missing("results.activities.0")
        .missing("results.deletions.0");

    app.get("/search?q=Theta")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("totals.activities", 1)
        .equals("totals.deletions", 1)
        .equals("results.activities.0.title", "Theta Activity")
        .equals("results.deletions.0.title", "Theta Deletion");

    Ok(())
}

#[laravel::test]
async fn search_reports_totals_beyond_the_preview_limit(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    for index in 0..7 {
        Book::factory().titled(&format!("Rust Book {index}")).create().await?;
    }

    app.get("/search?q=Rust")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Search/Index")
        .equals("totals.books", 7)
        .equals("results.books.0.title", "Rust Book 0")
        .equals("results.books.4.title", "Rust Book 4")
        .missing("results.books.5");

    Ok(())
}

#[laravel::test]
async fn an_overlong_term_is_reported_instead_of_being_dropped(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    Book::factory().titled("Rust").create().await?;
    let overlong = "a".repeat(101);

    app.get(format!("/search?q={overlong}"))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Search/Index")
        .equals("term", overlong.as_str())
        .equals("validation_error", "كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.")
        .equals("totals.books", 0)
        .missing("results.books.0");

    let limit = "a".repeat(100);
    app.get(format!("/search?q={limit}"))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Search/Index")
        .equals("term", limit.as_str())
        .equals("validation_error", json!(null));

    Ok(())
}

#[laravel::test]
async fn an_empty_term_returns_no_results(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    Book::factory().titled("Rust").create().await?;

    app.get("/search")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("term", "")
        .missing("results.books.0");

    Ok(())
}

#[laravel::test]
async fn restricted_entities_are_hidden_from_search_without_clearance(app: Application) -> laravel::Result<()> {
    let mut book = Book::factory().titled("Rust Secret Book").create().await?;
    let mut manuscript = Manuscript::factory().titled("Rust Secret Manuscript").create().await?;
    let mut audio = Audio::factory().titled("Rust Secret Audio").create().await?;
    let mut video = Video::factory().titled("Rust Secret Video").create().await?;
    update!(book { is_restricted: true }).await?;
    update!(manuscript { is_restricted: true }).await?;
    update!(audio { is_restricted: true }).await?;
    update!(video { is_restricted: true }).await?;

    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    app.get("/search?q=Rust+Secret")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Search/Index")
        .missing("results.books.0")
        .missing("results.manuscripts.0")
        .missing("results.audios.0")
        .missing("results.videos.0");

    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    app.get("/search?q=Rust+Secret")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("results.books.0.title", "Rust Secret Book")
        .equals("results.manuscripts.0.title", "Rust Secret Manuscript")
        .equals("results.audios.0.title", "Rust Secret Audio")
        .equals("results.videos.0.title", "Rust Secret Video");

    Ok(())
}
