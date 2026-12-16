use app::models::{Author, Category, Manuscript, ManuscriptStatus, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_manuscripts(app: Application) {
    app.get("/manuscripts").await.assert_redirect_to("/login");
    app.post("/manuscripts")
        .form([("title", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_manuscripts_and_filters_by_search_and_status(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Manuscript::factory().titled("Al-Shifa").create().await?;
    Manuscript::factory()
        .titled("Al-Qanun")
        .with_status(ManuscriptStatus::Published)
        .create()
        .await?;
    let mut deleted = Manuscript::factory().titled("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/manuscripts").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Manuscripts/Index")
        .equals("manuscripts.total", 2)
        .equals("manuscripts.data.0.title", "Al-Qanun")
        .equals("manuscripts.data.1.title", "Al-Shifa")
        .missing("manuscripts.data.2");

    app.get("/manuscripts?q=Shifa")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("manuscripts.total", 1)
        .equals("manuscripts.data.0.title", "Al-Shifa");

    app.get("/manuscripts?status=published")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("manuscripts.total", 1)
        .equals("manuscripts.data.0.title", "Al-Qanun");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_manuscript_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/manuscripts/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/manuscripts/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Create")
        .equals("statuses.0.value", "draft");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_manuscript(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let book = app::models::Book::factory().titled("Al-Shifa").create().await?;

    let response = app
        .post("/manuscripts")
        .acting_as(&user)
        .form(vec![
            ("title", "Al-Shifa".to_owned()),
            ("original_title", "Kitab al-Shifa".to_owned()),
            ("scribe", "Ibn Sina".to_owned()),
            ("status", "collated".to_owned()),
            ("century", "5".to_owned()),
            ("pages_count", "120".to_owned()),
            ("repository", "Bibliothèque nationale".to_owned()),
            ("book_id", book.id.to_string()),
        ])
        .await;

    let manuscript = Manuscript::first_where(Manuscript::title.eq("Al-Shifa"))
        .await?
        .expect("the manuscript was stored");

    response.assert_redirect_to(format!("/manuscripts/{}", manuscript.id));
    assert_eq!(manuscript.slug, "al-shifa");
    assert_eq!(manuscript.status, ManuscriptStatus::Collated);
    assert_eq!(manuscript.century, Some(5));
    assert_eq!(manuscript.pages_count, 120);
    assert_eq!(manuscript.book_id, Some(book.id));

    Ok(())
}

#[laravel::test]
async fn a_repeated_manuscript_title_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/manuscripts")
            .acting_as(&user)
            .form([("title", "Al-Shifa")])
            .await
            .assert_redirect();
    }

    let slugs = Manuscript::query()
        .filter(Manuscript::title.eq("Al-Shifa"))
        .order_by(Manuscript::slug)
        .pluck(Manuscript::slug)
        .await?;

    assert_eq!(slugs, ["al-shifa", "al-shifa-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_manuscript_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/manuscripts")
        .acting_as(&user)
        .form([("title", ""), ("century", "0")])
        .await
        .assert_redirect()
        .assert_invalid(&["title", "century"]);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_link_authors_and_categories_to_a_manuscript(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let author = Author::factory().named("Ibn Sina").create().await?;
    let category = Category::factory().named("Philosophy").create().await?;

    app.post("/manuscripts")
        .acting_as(&user)
        .form(vec![
            ("title", "Al-Shifa".to_owned()),
            ("author_ids[]", author.id.to_string()),
            ("category_ids[]", category.id.to_string()),
        ])
        .await
        .assert_redirect();

    let manuscript = Manuscript::first_where(Manuscript::title.eq("Al-Shifa"))
        .await?
        .expect("the manuscript was stored");

    let authors = manuscript.authors().get().await?;
    assert_eq!(authors.len(), 1);
    assert_eq!(authors[0].full_name, "Ibn Sina");

    let categories = manuscript.categories().get().await?;
    assert_eq!(categories.len(), 1);
    assert_eq!(categories[0].name, "Philosophy");

    Ok(())
}

#[laravel::test]
async fn linking_a_missing_author_to_a_manuscript_is_rejected(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let ghost = laravel::str::Uuid::from_u128(1);

    app.post("/manuscripts")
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
async fn the_show_page_displays_a_manuscript(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let manuscript = Manuscript::factory().titled("Al-Shifa").create().await?;

    app.get(format!("/manuscripts/{}", manuscript.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Show")
        .equals("manuscript.title", "Al-Shifa")
        .equals("manuscript.slug", manuscript.slug);

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_manuscript(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let manuscript = Manuscript::factory().titled("Al-Shifa").create().await?;

    app.get(format!("/manuscripts/{}/edit", manuscript.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Edit")
        .equals("manuscript.title", "Al-Shifa")
        .equals("statuses.0.value", "draft");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_manuscript(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let manuscript = Manuscript::factory().titled("Old").create().await?;
    let original_slug = manuscript.slug.clone();

    app.patch(format!("/manuscripts/{}", manuscript.id))
        .acting_as(&user)
        .form([("title", "New"), ("status", "edited"), ("is_verified", "1")])
        .await
        .assert_redirect_to(format!("/manuscripts/{}", manuscript.id));

    let updated = Manuscript::find_or_fail(manuscript.id).await?;
    assert_eq!(updated.title, "New");
    assert_eq!(updated.status, ManuscriptStatus::Edited);
    assert!(updated.is_verified);
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_manuscript(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let manuscript = Manuscript::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/manuscripts/{}", manuscript.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/manuscripts/{}", manuscript.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/manuscripts");

    let deleted = Manuscript::find_or_fail(manuscript.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/manuscripts/{}", manuscript.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_manuscripts(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let manuscript = Manuscript::factory().create().await?;
    let uri = format!("/manuscripts/{}", manuscript.id);

    app.post("/manuscripts")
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
async fn a_restricted_manuscript_is_hidden_from_roles_without_clearance(app: Application) -> laravel::Result<()> {
    let mut item = Manuscript::factory().create().await?;
    update!(item { is_restricted: true }).await?;
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    let uri = format!("/manuscripts/{}", item.id);

    app.get(&uri).acting_as(&researcher).await.assert_status(403);
    app.get(&uri).acting_as(&verified).await.assert_ok();

    Ok(())
}
