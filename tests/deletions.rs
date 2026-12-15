use app::models::{Book, Deletion, User, UserRole};
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_deletions(app: Application) {
    app.get("/deletions").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn only_auditors_can_browse_deletions(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let auditor = User::factory().with_role(UserRole::SystemAuditor).create().await?;
    let admin = User::factory().super_admin().create().await?;

    app.get("/deletions").acting_as(&researcher).await.assert_status(403);
    app.get("/deletions").acting_as(&auditor).await.assert_ok();
    app.get("/deletions").acting_as(&admin).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn the_index_lists_deletions_and_filters_by_reason_or_user(app: Application) -> laravel::Result<()> {
    let auditor = User::factory().with_role(UserRole::SystemAuditor).create().await?;
    let writer = User::factory().create().await?;
    let writer_name = writer.name.clone();
    let book = Book::factory().create().await?;

    Deletion::factory()
        .by(&writer)
        .on_book(&book)
        .reasoned("Duplicate record")
        .create()
        .await?;
    Deletion::factory()
        .by(&writer)
        .on_book(&book)
        .reasoned("Obsolete edition")
        .create()
        .await?;

    app.get("/deletions")
        .acting_as(&auditor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Deletions/Index")
        .equals("deletions.total", 2)
        .equals("deletions.data.0.reason", "Obsolete edition")
        .equals("deletions.data.0.user.name", writer_name.as_str());

    app.get("/deletions?search=Duplicate")
        .acting_as(&auditor)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("deletions.total", 1)
        .equals("deletions.data.0.reason", "Duplicate record");

    app.get(format!("/deletions?search={}", writer_name.replace(' ', "%20")))
        .acting_as(&auditor)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("deletions.total", 2);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_deletion_snapshot(app: Application) -> laravel::Result<()> {
    let auditor = User::factory().with_role(UserRole::SystemAuditor).create().await?;
    let writer = User::factory().create().await?;
    let book = Book::factory().create().await?;
    let writer_name = writer.name.clone();
    let deletion = Deletion::factory()
        .by(&writer)
        .on_book(&book)
        .reasoned("Duplicate record")
        .with_snapshot(json!({ "title": "Old Book" }))
        .create()
        .await?;

    app.get(format!("/deletions/{}", deletion.id))
        .acting_as(&auditor)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Deletions/Show")
        .equals("deletion.entity_type", "book")
        .equals("deletion.entity_id", book.id.to_string())
        .equals("deletion.reason", "Duplicate record")
        .equals("deletion.user.name", writer_name.as_str())
        .equals("deletion.snapshot_data.title", "Old Book");

    Ok(())
}

#[laravel::test]
async fn deletions_have_no_write_routes(app: Application) -> laravel::Result<()> {
    let auditor = User::factory().with_role(UserRole::SystemAuditor).create().await?;
    let deletion = Deletion::factory().create().await?;

    app.get("/deletions/create")
        .acting_as(&auditor)
        .await
        .assert_status(404);
    app.post("/deletions").acting_as(&auditor).await.assert_status(405);
    app.get(format!("/deletions/{}/edit", deletion.id))
        .acting_as(&auditor)
        .await
        .assert_status(404);
    app.delete(format!("/deletions/{}", deletion.id))
        .acting_as(&auditor)
        .await
        .assert_status(405);

    Ok(())
}
