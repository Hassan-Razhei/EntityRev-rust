use app::models::{Author, Category, ContentNode, Manuscript, ManuscriptStatus, StudioEntityType, User, UserRole};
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
            ("work_code", "SHIFA-1".to_owned()),
            ("scribe", "Ibn Sina".to_owned()),
            ("status", "collated".to_owned()),
            ("century", "5".to_owned()),
            ("pages_count", "120".to_owned()),
            ("parts", "جزآن".to_owned()),
            ("quires_count", "14".to_owned()),
            ("lines_per_page", "21".to_owned()),
            ("inscriptions", "وقف على المدرسة".to_owned()),
            ("repository", "Bibliothèque nationale".to_owned()),
            ("book_id", book.id.to_string()),
        ])
        .await;

    let manuscript = Manuscript::first_where(Manuscript::title.eq("Al-Shifa"))
        .await?
        .expect("the manuscript was stored");

    response.assert_redirect_to(format!("/manuscripts/{}", manuscript.id));
    assert_eq!(manuscript.slug, "al-shifa");
    assert_eq!(manuscript.work_code.as_deref(), Some("SHIFA-1"));
    assert_eq!(manuscript.status, ManuscriptStatus::Collated);
    assert_eq!(manuscript.century, Some(5));
    assert_eq!(manuscript.pages_count, 120);
    assert_eq!(manuscript.parts.as_deref(), Some("جزآن"));
    assert_eq!(manuscript.quires_count, Some(14));
    assert_eq!(manuscript.lines_per_page, Some(21));
    assert_eq!(manuscript.inscriptions.as_deref(), Some("وقف على المدرسة"));
    assert_eq!(manuscript.book_id, Some(book.id));

    Ok(())
}

#[laravel::test]
async fn manuscript_copies_can_share_a_work_code(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    for title in ["Copy One", "Copy Two"] {
        app.post("/manuscripts")
            .acting_as(&user)
            .form([("title", title), ("work_code", "SHIFA-SHARED")])
            .await
            .assert_redirect();
    }

    let copies = Manuscript::query()
        .filter(Manuscript::work_code.eq("SHIFA-SHARED"))
        .get()
        .await?;
    assert_eq!(copies.len(), 2);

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
        .form([
            ("title", ""),
            ("century", "0"),
            ("quires_count", "-1"),
            ("lines_per_page", "0"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["title", "century", "quires_count", "lines_per_page"]);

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
    let book = app::models::Book::factory().titled("Al-Shifa Book").create().await?;
    let mut manuscript = Manuscript::factory().titled("Al-Shifa").create().await?;
    update!(manuscript { book_id: Some(book.id) }).await?;

    app.get(format!("/manuscripts/{}", manuscript.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Show")
        .equals("manuscript.title", "Al-Shifa")
        .equals("manuscript.slug", manuscript.slug)
        .equals("manuscript.book.title", "Al-Shifa Book");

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
        .form([
            ("title", "New"),
            ("status", "edited"),
            ("is_verified", "1"),
            ("parts", "ثلاثة أجزاء"),
            ("quires_count", "18"),
            ("lines_per_page", "23"),
            ("inscriptions", "قيد جديد"),
        ])
        .await
        .assert_redirect_to(format!("/manuscripts/{}", manuscript.id));

    let updated = Manuscript::find_or_fail(manuscript.id).await?;
    assert_eq!(updated.title, "New");
    assert_eq!(updated.status, ManuscriptStatus::Edited);
    assert!(updated.is_verified);
    assert_eq!(updated.parts.as_deref(), Some("ثلاثة أجزاء"));
    assert_eq!(updated.quires_count, Some(18));
    assert_eq!(updated.lines_per_page, Some(23));
    assert_eq!(updated.inscriptions.as_deref(), Some("قيد جديد"));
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
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;
    let uri = format!("/manuscripts/{}", item.id);

    app.get(&uri).acting_as(&researcher).await.assert_status(403);
    app.get(&uri).acting_as(&verified).await.assert_ok();

    app.get("/manuscripts")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("manuscripts.total", 0);
    app.get("/manuscripts")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("manuscripts.total", 1);

    app.get(format!("/manuscripts/{}/edit", item.id))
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
async fn a_guest_is_redirected_to_login_from_the_manuscript_viewer(app: Application) -> laravel::Result<()> {
    let manuscript = Manuscript::factory().create().await?;

    app.get(format!("/manuscripts/{}/viewer", manuscript.id))
        .await
        .assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn the_manuscript_viewer_shows_ordered_pages_and_same_work_code_siblings(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let mut manuscript = Manuscript::factory().titled("Al-Shifa").create().await?;
    update!(manuscript {
        work_code: Some("SHIFA-1".to_owned()),
        cover_path: Some("covers/shifa.jpg".to_owned()),
    })
    .await?;

    let mut third = ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, manuscript.id)
        .titled("Page 3")
        .ordered(3)
        .create()
        .await?;
    update!(third {
        metadata: serde_json::json!({ "image_url": "" })
    })
    .await?;
    let mut second = ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, manuscript.id)
        .titled("Page 2")
        .ordered(2)
        .create()
        .await?;
    update!(second {
        metadata: serde_json::json!({ "image_url": "manuscripts/shifa/page-2.jpg" })
    })
    .await?;
    let mut first = ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, manuscript.id)
        .titled("Page 1")
        .ordered(1)
        .create()
        .await?;
    update!(first {
        metadata: serde_json::json!({ "image_url": "https://example.test/page-1.jpg" })
    })
    .await?;

    let mut sibling = Manuscript::factory().titled("Al-Shifa copy").create().await?;
    update!(sibling {
        work_code: Some("SHIFA-1".to_owned())
    })
    .await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, sibling.id)
        .titled("Copy page 1")
        .ordered(1)
        .create()
        .await?;

    let mut unrelated = Manuscript::factory().titled("Al-Qanun").create().await?;
    update!(unrelated {
        work_code: Some("SHIFA-2".to_owned())
    })
    .await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, unrelated.id)
        .titled("Unrelated page")
        .create()
        .await?;

    app.get(format!("/manuscripts/{}/viewer", manuscript.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Viewer")
        .equals("manuscript.title", "Al-Shifa")
        .equals("manuscript.work_code", "SHIFA-1")
        .equals("manuscript.children.0.title", "Page 1")
        .equals("manuscript.children.1.title", "Page 2")
        .equals("manuscript.children.2.title", "Page 3")
        .equals("manuscript.children.0.image_url", "https://example.test/page-1.jpg")
        .equals(
            "manuscript.children.1.image_url",
            "/stream/image/manuscripts/shifa/page-2.jpg",
        )
        .equals("manuscript.children.2.image_url", "/stream/image/covers/shifa.jpg")
        .equals("siblings.0.title", "Al-Shifa copy")
        .equals("siblings.0.work_code", "SHIFA-1")
        .equals("siblings.0.children.0.title", "Copy page 1")
        .missing("siblings.1")
        .equals("active_child_id", serde_json::Value::Null);

    app.get(format!("/manuscripts/{}/viewer/{}", manuscript.id, second.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("active_child_id", second.id.to_string());

    app.get(format!("/manuscripts/{}/viewer/does-not-exist", manuscript.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn the_manuscript_viewer_enforces_restricted_access_and_visibility(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    let mut restricted = Manuscript::factory().create().await?;
    update!(restricted { is_restricted: true }).await?;
    let mut deleted = Manuscript::factory().create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let restricted_uri = format!("/manuscripts/{}/viewer", restricted.id);
    app.get(&restricted_uri).acting_as(&researcher).await.assert_status(403);
    app.get(&restricted_uri)
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia();

    app.get(format!("/manuscripts/{}/viewer", deleted.id))
        .acting_as(&researcher)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_chief_editor_can_restore_a_deleted_manuscript(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let item = Manuscript::factory().create().await?;

    app.delete(format!("/manuscripts/{}", item.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/manuscripts");
    assert!(Manuscript::find_or_fail(item.id).await?.deleted_at.is_some());

    app.post(format!("/manuscripts/{}/restore", item.id))
        .acting_as(&chief)
        .await
        .assert_redirect_to("/manuscripts");
    assert!(Manuscript::find_or_fail(item.id).await?.deleted_at.is_none());

    Ok(())
}
