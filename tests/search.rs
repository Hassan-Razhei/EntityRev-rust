use app::models::{Audio, Author, Book, Manuscript, Series, User, UserRole, Video};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_search(app: Application) {
    app.get("/search").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn the_search_matches_every_group_and_hides_deleted_rows(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Book::factory().titled("Rust in the Archive").create().await?;
    Manuscript::factory().titled("Rust Manuscript").create().await?;
    Audio::factory().titled("Rust Audio").create().await?;
    Video::factory().titled("Rust Video").create().await?;
    Author::factory().named("Rust Author").create().await?;
    Series::factory().titled("Rust Series").create().await?;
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
        .equals("results.series.0.title", "Rust Series")
        .missing("results.books.1");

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
