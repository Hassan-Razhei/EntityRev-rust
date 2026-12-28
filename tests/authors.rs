use app::models::{Author, Book, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_authors(app: Application) {
    app.get("/authors").await.assert_redirect_to("/login");
    app.post("/authors")
        .form([("full_name", "Hidden"), ("famous_name", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_authors_and_filters_by_search(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Author::factory().named("Ibn Sina").create().await?;
    Author::factory().named("Al Kindi").create().await?;
    let mut deleted = Author::factory().named("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/authors").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Authors/Index")
        .equals("authors.total", 2)
        .equals("authors.data.0.full_name", "Al Kindi")
        .equals("authors.data.1.full_name", "Ibn Sina")
        .missing("authors.data.2");

    let filtered = app.get("/authors?q=Ibn").acting_as(&user).await;
    filtered
        .assert_ok()
        .assert_inertia()
        .equals("authors.total", 1)
        .equals("authors.data.0.full_name", "Ibn Sina");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/authors/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/authors/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Authors/Create");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_an_author(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    let response = app
        .post("/authors")
        .acting_as(&user)
        .form([
            ("full_name", "Ibn Sina"),
            ("famous_name", "Avicenna"),
            ("century_hijri", "5"),
            ("madhab", "Hanafi"),
            ("bio", "A physician and philosopher."),
        ])
        .await;

    let author = Author::first_where(Author::full_name.eq("Ibn Sina"))
        .await?
        .expect("the author was stored");

    response.assert_redirect_to(format!("/authors/{}", author.id));
    assert_eq!(author.slug, "ibn-sina");
    assert_eq!(author.famous_name, "Avicenna");
    assert_eq!(author.century_hijri, Some(5));
    assert_eq!(author.madhab.as_deref(), Some("Hanafi"));
    assert_eq!(author.bio.as_deref(), Some("A physician and philosopher."));
    assert!(!author.is_verified);

    Ok(())
}

#[laravel::test]
async fn a_repeated_name_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/authors")
            .acting_as(&user)
            .form([("full_name", "Ibn Sina"), ("famous_name", "Avicenna")])
            .await
            .assert_redirect();
    }

    let slugs = Author::query()
        .filter(Author::full_name.eq("Ibn Sina"))
        .order_by(Author::slug)
        .pluck(Author::slug)
        .await?;

    assert_eq!(slugs, ["ibn-sina", "ibn-sina-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_an_author_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/authors")
        .acting_as(&user)
        .form([("full_name", ""), ("famous_name", ""), ("century_hijri", "20")])
        .await
        .assert_redirect()
        .assert_invalid(&["full_name", "famous_name", "century_hijri"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_an_author(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let author = Author::factory().named("Ibn Sina").create().await?;
    let book = Book::factory().create().await?;
    book.authors().attach(&author).await?;

    app.get(format!("/authors/{}", author.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Authors/Show")
        .equals("author.full_name", "Ibn Sina")
        .equals("author.slug", author.slug)
        .equals("author.books_count", 1)
        .equals("author.manuscripts_count", 0);

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_author(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let author = Author::factory().named("Ibn Sina").create().await?;

    app.get(format!("/authors/{}/edit", author.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Authors/Edit")
        .equals("author.full_name", "Ibn Sina");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_an_author(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let author = Author::factory().named("Old").create().await?;
    let original_slug = author.slug.clone();

    app.patch(format!("/authors/{}", author.id))
        .acting_as(&user)
        .form([("full_name", "New"), ("madhab", "Shafi'i")])
        .await
        .assert_redirect_to(format!("/authors/{}", author.id));

    let updated = Author::find_or_fail(author.id).await?;
    assert_eq!(updated.full_name, "New");
    assert_eq!(updated.madhab.as_deref(), Some("Shafi'i"));
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_an_author(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let author = Author::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/authors/{}", author.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/authors/{}", author.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/authors");

    let deleted = Author::find_or_fail(author.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/authors/{}", author.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_authors(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let author = Author::factory().create().await?;
    let uri = format!("/authors/{}", author.id);

    app.post("/authors")
        .acting_as(&user)
        .form([("full_name", "Nope"), ("famous_name", "Nope")])
        .await
        .assert_status(403);
    app.patch(&uri)
        .acting_as(&user)
        .form([("full_name", "Nope")])
        .await
        .assert_status(403);
    app.delete(&uri).acting_as(&user).await.assert_status(403);

    Ok(())
}

#[laravel::test]
async fn chief_editors_can_bulk_delete_authors(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let first = Author::factory().create().await?;
    let second = Author::factory().create().await?;
    let kept = Author::factory().create().await?;

    app.post("/authors/bulk-destroy")
        .acting_as(&chief)
        .form(vec![("ids[]", first.id.to_string()), ("ids[]", second.id.to_string())])
        .await
        .assert_redirect_to("/authors");

    assert!(Author::find_or_fail(first.id).await?.deleted_at.is_some());
    assert!(Author::find_or_fail(second.id).await?.deleted_at.is_some());
    assert!(Author::find_or_fail(kept.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn researchers_cannot_bulk_delete_authors(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Author::factory().create().await?;

    app.post("/authors/bulk-destroy")
        .acting_as(&researcher)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_status(403);

    assert!(Author::find_or_fail(item.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn a_chief_editor_can_restore_a_deleted_author(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let author = Author::factory().create().await?;

    app.delete(format!("/authors/{}", author.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/authors");
    assert!(Author::find_or_fail(author.id).await?.deleted_at.is_some());

    app.post(format!("/authors/{}/restore", author.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/authors");

    assert!(Author::find_or_fail(author.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn only_the_super_admin_can_force_delete_an_author(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let admin = User::factory().super_admin().create().await?;
    let author = Author::factory().create().await?;

    app.delete(format!("/authors/{}", author.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/authors");
    assert!(Author::find_or_fail(author.id).await?.deleted_at.is_some());

    app.delete(format!("/authors/{}/force-delete", author.id))
        .acting_as(&chief)
        .await
        .assert_status(403);
    assert!(Author::find(author.id).await?.is_some());

    app.delete(format!("/authors/{}/force-delete", author.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/authors");
    assert!(Author::find(author.id).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn author_deletion_actions_return_to_the_cockpit(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let cockpit = "/superadmin/dashboard?sort=name#deletions";

    let bulk = Author::factory().create().await?;
    app.post("/authors/bulk-destroy")
        .acting_as(&admin)
        .header("x-cockpit-return-to", cockpit)
        .form(vec![("ids[]", bulk.id.to_string())])
        .await
        .assert_redirect_to(cockpit);

    let restored = Author::factory().create().await?;
    app.delete(format!("/authors/{}", restored.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/authors");
    app.post(format!("/authors/{}/restore", restored.id))
        .acting_as(&admin)
        .header("x-cockpit-return-to", cockpit)
        .await
        .assert_redirect_to(cockpit);
    assert!(Author::find_or_fail(restored.id).await?.deleted_at.is_none());

    let removed = Author::factory().create().await?;
    app.delete(format!("/authors/{}", removed.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/authors");
    app.delete(format!("/authors/{}/force-delete", removed.id))
        .acting_as(&admin)
        .header("x-cockpit-return-to", cockpit)
        .await
        .assert_redirect_to(cockpit);
    assert!(Author::find(removed.id).await?.is_none());

    Ok(())
}
