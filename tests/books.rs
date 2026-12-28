use app::models::{Author, Book, Category, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_books(app: Application) {
    app.get("/books").await.assert_redirect_to("/login");
    app.post("/books")
        .form([("title", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_books_and_filters_by_search(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Book::factory().titled("Al-Shifa").create().await?;
    Book::factory().titled("Al-Qanun").create().await?;
    let mut deleted = Book::factory().titled("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/books").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Books/Index")
        .equals("books.total", 2)
        .equals("books.data.0.title", "Al-Qanun")
        .equals("books.data.1.title", "Al-Shifa")
        .missing("books.data.2");

    let filtered = app.get("/books?q=Shifa").acting_as(&user).await;
    filtered
        .assert_ok()
        .assert_inertia()
        .equals("books.total", 1)
        .equals("books.data.0.title", "Al-Shifa");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_book_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/books/create").acting_as(&researcher).await.assert_status(403);

    app.get("/books/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Books/Create")
        .equals("statuses.0.value", "draft");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_book(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    let response = app
        .post("/books")
        .acting_as(&user)
        .form([
            ("title", "Al-Shifa"),
            ("subtitle", "Kitab al-Shifa"),
            ("author", "Ibn Sina"),
            ("status", "verified"),
            ("volumes_count", "2"),
            ("pages_count", "480"),
            ("abstract_text", "A philosophical encyclopedia."),
        ])
        .await;

    let book = Book::first_where(Book::title.eq("Al-Shifa"))
        .await?
        .expect("the book was stored");

    response.assert_redirect_to(format!("/books/{}", book.id));
    assert_eq!(book.slug, "al-shifa");
    assert_eq!(book.status, app::models::BookStatus::Verified);
    assert_eq!(book.volumes_count, 2);
    assert_eq!(book.pages_count, 480);
    assert_eq!(book.abstract_text.as_deref(), Some("A philosophical encyclopedia."));
    assert!(!book.is_featured);

    Ok(())
}

#[laravel::test]
async fn a_repeated_title_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/books")
            .acting_as(&user)
            .form([("title", "Al-Shifa")])
            .await
            .assert_redirect();
    }

    let slugs = Book::query()
        .filter(Book::title.eq("Al-Shifa"))
        .order_by(Book::slug)
        .pluck(Book::slug)
        .await?;

    assert_eq!(slugs, ["al-shifa", "al-shifa-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_book_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/books")
        .acting_as(&user)
        .form([("title", ""), ("volumes_count", "0")])
        .await
        .assert_redirect()
        .assert_invalid(&["title", "volumes_count"]);

    Ok(())
}

#[laravel::test]
async fn an_isbn_must_be_unique(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    for title in ["First", "Second"] {
        app.post("/books")
            .acting_as(&user)
            .form([("title", title), ("isbn", "978-1-4028-9462-6")])
            .await;
    }

    app.post("/books")
        .acting_as(&user)
        .form([("title", "Third"), ("isbn", "978-1-4028-9462-6")])
        .await
        .assert_redirect()
        .assert_invalid(&["isbn"]);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_link_authors_and_categories_to_a_book(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let author = Author::factory().named("Ibn Sina").create().await?;
    let category = Category::factory().named("Philosophy").create().await?;

    app.post("/books")
        .acting_as(&user)
        .form(vec![
            ("title", "Al-Shifa".to_owned()),
            ("author_ids[]", author.id.to_string()),
            ("category_ids[]", category.id.to_string()),
        ])
        .await
        .assert_redirect();

    let book = Book::first_where(Book::title.eq("Al-Shifa"))
        .await?
        .expect("the book was stored");

    let authors = book.authors().get().await?;
    assert_eq!(authors.len(), 1);
    assert_eq!(authors[0].full_name, "Ibn Sina");

    let categories = book.categories().get().await?;
    assert_eq!(categories.len(), 1);
    assert_eq!(categories[0].name, "Philosophy");

    Ok(())
}

#[laravel::test]
async fn updating_a_book_syncs_links_only_when_sent(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let first = Author::factory().named("Ibn Sina").create().await?;
    let second = Author::factory().named("Al Kindi").create().await?;
    let book = Book::factory().titled("Al-Shifa").create().await?;

    app.patch(format!("/books/{}", book.id))
        .acting_as(&user)
        .form(vec![("author_ids[]", first.id.to_string())])
        .await
        .assert_redirect();

    app.patch(format!("/books/{}", book.id))
        .acting_as(&user)
        .form(vec![
            ("author_ids[]", second.id.to_string()),
            (
                "category_ids[]",
                Category::factory().named("Medicine").create().await?.id.to_string(),
            ),
        ])
        .await
        .assert_redirect();

    let authors = book.authors().get().await?;
    assert_eq!(authors.len(), 1);
    assert_eq!(authors[0].full_name, "Al Kindi");
    assert_eq!(book.categories().get().await?.len(), 1);

    app.patch(format!("/books/{}", book.id))
        .acting_as(&user)
        .form([("title", "Al-Qanun")])
        .await
        .assert_redirect();

    assert_eq!(book.authors().get().await?.len(), 1);

    Ok(())
}

#[laravel::test]
async fn linking_a_missing_author_is_rejected(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let ghost = laravel::str::Uuid::from_u128(1);

    app.post("/books")
        .acting_as(&user)
        .form(vec![
            ("title", "Al-Qanun".to_owned()),
            ("author_ids[]", ghost.to_string()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["author_ids.0"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_book(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let book = Book::factory().titled("Al-Shifa").create().await?;

    app.get(format!("/books/{}", book.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Books/Show")
        .equals("book.title", "Al-Shifa")
        .equals("book.slug", book.slug);

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_book(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let book = Book::factory().titled("Al-Shifa").create().await?;

    app.get(format!("/books/{}/edit", book.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Books/Edit")
        .equals("book.title", "Al-Shifa")
        .equals("statuses.0.value", "draft");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_book(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().titled("Old").create().await?;
    let original_slug = book.slug.clone();

    app.patch(format!("/books/{}", book.id))
        .acting_as(&user)
        .form([("title", "New"), ("status", "published"), ("is_featured", "1")])
        .await
        .assert_redirect_to(format!("/books/{}", book.id));

    let updated = Book::find_or_fail(book.id).await?;
    assert_eq!(updated.title, "New");
    assert_eq!(updated.status, app::models::BookStatus::Published);
    assert!(updated.is_featured);
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_book(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let book = Book::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/books/{}", book.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/books/{}", book.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/books");

    let deleted = Book::find_or_fail(book.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/books/{}", book.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_books(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let book = Book::factory().create().await?;
    let uri = format!("/books/{}", book.id);

    app.post("/books")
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
async fn a_restricted_book_is_hidden_from_roles_without_clearance(app: Application) -> laravel::Result<()> {
    let mut item = Book::factory().create().await?;
    update!(item { is_restricted: true }).await?;
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;
    let uri = format!("/books/{}", item.id);

    app.get(&uri).acting_as(&researcher).await.assert_status(403);
    app.get(&uri).acting_as(&verified).await.assert_ok();

    app.get("/books")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.total", 0);
    app.get("/books")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("books.total", 1);

    app.get(format!("/books/{}/edit", item.id))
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
async fn book_actions_return_to_the_cockpit_when_requested(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let cockpit = "/superadmin/dashboard?search=Shifa&page=2#books";

    app.post("/books")
        .acting_as(&user)
        .header("x-cockpit-return-to", cockpit)
        .form([("title", "Al-Shifa")])
        .await
        .assert_redirect_to(cockpit);

    let book = Book::first_where(Book::title.eq("Al-Shifa"))
        .await?
        .expect("the book was stored");

    app.patch(format!("/books/{}", book.id))
        .acting_as(&user)
        .header("x-cockpit-return-to", cockpit)
        .form([("title", "Al-Shifa 2")])
        .await
        .assert_redirect_to(cockpit);

    app.delete(format!("/books/{}", book.id))
        .acting_as(&user)
        .header("x-cockpit-return-to", cockpit)
        .await
        .assert_redirect_to(cockpit);

    let other = Book::factory().create().await?;
    app.delete(format!("/books/{}", other.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/books");

    Ok(())
}

#[laravel::test]
async fn book_actions_ignore_unsafe_cockpit_return_targets(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let uri = format!("/books/{}", book.id);

    for target in [
        "https://evil.example/superadmin/dashboard",
        "//evil.example/superadmin/dashboard",
        "/superadmin/dashboard/evil",
        "/superadmin/dashboard\\evil",
        "/superadmin/dashboard\"evil",
    ] {
        app.patch(&uri)
            .acting_as(&user)
            .header("x-cockpit-return-to", target)
            .form([("title", "Still safe")])
            .await
            .assert_redirect_to(&uri);
    }

    Ok(())
}

#[laravel::test]
async fn invalid_book_input_returns_to_the_form_instead_of_the_cockpit(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/books")
        .acting_as(&user)
        .from("/books/create?return_to=%2Fsuperadmin%2Fdashboard%23books")
        .header("x-cockpit-return-to", "/superadmin/dashboard#books")
        .form([("title", "")])
        .await
        .assert_redirect_back_with_errors(&["title"]);

    Ok(())
}

#[laravel::test]
async fn book_update_uses_the_inertia_redirect_for_cockpit_fragment_targets(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let cockpit = "/superadmin/dashboard#books";

    let response = app
        .patch(format!("/books/{}", book.id))
        .acting_as(&user)
        .header("x-inertia", "true")
        .header("x-cockpit-return-to", cockpit)
        .form([("title", "Updated")])
        .await;

    response.assert_status(409);
    assert_eq!(response.header("x-inertia-redirect"), Some(cockpit));

    Ok(())
}

#[laravel::test]
async fn a_chief_editor_can_restore_a_deleted_book_from_the_cockpit_and_others_cannot(
    app: Application,
) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Book::factory().create().await?;

    app.delete(format!("/books/{}", item.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/books");
    assert!(Book::find_or_fail(item.id).await?.deleted_at.is_some());

    app.post(format!("/books/{}/restore", item.id))
        .acting_as(&researcher)
        .await
        .assert_status(403);
    assert!(Book::find_or_fail(item.id).await?.deleted_at.is_some());

    let cockpit = "/superadmin/dashboard?sort=name#deletions";
    app.post(format!("/books/{}/restore", item.id))
        .acting_as(&chief)
        .header("x-cockpit-return-to", cockpit)
        .await
        .assert_redirect_to(cockpit);
    assert!(Book::find_or_fail(item.id).await?.deleted_at.is_none());
    app.get(format!("/books/{}", item.id))
        .acting_as(&chief)
        .await
        .assert_ok();

    Ok(())
}
