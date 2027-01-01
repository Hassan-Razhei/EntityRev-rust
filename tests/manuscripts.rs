use app::models::{Author, Category, ContentNode, Manuscript, ManuscriptStatus, StudioEntityType, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;
use serde_json::json;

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
async fn an_overlong_manuscript_search_is_reported_instead_of_being_dropped(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Manuscript::factory().titled("Al-Shifa").create().await?;
    let overlong = "a".repeat(101);

    app.get(format!("/manuscripts?q={overlong}"))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Index")
        .equals("filters.q", overlong.as_str())
        .equals("validation_error", "كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.")
        .equals("manuscripts.total", 0)
        .missing("manuscripts.data.0");

    let limit = "a".repeat(100);
    app.get(format!("/manuscripts?q={limit}"))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Index")
        .equals("filters.q", limit.as_str())
        .equals("validation_error", json!(null));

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
    let mut manuscript = Manuscript::factory()
        .titled("Al-Shifa")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(manuscript { book_id: Some(book.id) }).await?;

    app.get(format!("/manuscripts/{}", manuscript.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Show")
        .equals("manuscript.title", "Al-Shifa")
        .equals("manuscript.slug", manuscript.slug)
        .equals("manuscript.copy_symbol", "أ")
        .equals("manuscript.book.title", "Al-Shifa Book");

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_manuscript(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let manuscript = Manuscript::factory()
        .titled("Al-Shifa")
        .with_copy_symbol("ب")
        .create()
        .await?;

    app.get(format!("/manuscripts/{}/edit", manuscript.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Manuscripts/Edit")
        .equals("manuscript.title", "Al-Shifa")
        .equals("manuscript.copy_symbol", "ب")
        .equals("statuses.0.value", "draft");

    Ok(())
}

#[laravel::test]
async fn manuscript_copy_symbol_is_trimmed_blank_is_null_and_length_is_limited(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/manuscripts")
        .acting_as(&user)
        .form([
            ("title", "Padded symbol"),
            ("work_code", "MS-PAD"),
            ("copy_symbol", "  أ  "),
        ])
        .await
        .assert_redirect();

    let padded = Manuscript::first_where(Manuscript::title.eq("Padded symbol"))
        .await?
        .expect("the padded manuscript was stored");
    assert_eq!(padded.copy_symbol.as_deref(), Some("أ"));

    app.post("/manuscripts")
        .acting_as(&user)
        .form([
            ("title", "Blank symbol"),
            ("work_code", "MS-BLANK"),
            ("copy_symbol", "   "),
        ])
        .await
        .assert_redirect();

    let blank = Manuscript::first_where(Manuscript::title.eq("Blank symbol"))
        .await?
        .expect("the blank manuscript was stored");
    assert_eq!(blank.copy_symbol, None);

    let too_long = "أ".repeat(21);
    app.post("/manuscripts")
        .acting_as(&user)
        .form([
            ("title", "Too long symbol"),
            ("work_code", "MS-LONG"),
            ("copy_symbol", too_long.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);
    assert!(
        Manuscript::first_where(Manuscript::title.eq("Too long symbol"))
            .await?
            .is_none()
    );

    let exact = "أ".repeat(20);
    app.post("/manuscripts")
        .acting_as(&user)
        .form([
            ("title", "Exact symbol"),
            ("work_code", "MS-EXACT"),
            ("copy_symbol", exact.as_str()),
        ])
        .await
        .assert_redirect();
    let exact_row = Manuscript::first_where(Manuscript::title.eq("Exact symbol"))
        .await?
        .expect("the exact-length symbol was stored");
    assert_eq!(exact_row.copy_symbol.as_deref(), Some(exact.as_str()));

    for (title, symbol) in [("Hamza symbol", "أ"), ("Alef symbol", "ا")] {
        app.post("/manuscripts")
            .acting_as(&user)
            .form([("title", title), ("work_code", "MS-HAMZA"), ("copy_symbol", symbol)])
            .await
            .assert_redirect();
    }
    let hamza_symbols = Manuscript::query()
        .filter(Manuscript::work_code.eq("MS-HAMZA"))
        .get()
        .await?;
    assert_eq!(hamza_symbols.len(), 2);
    assert!(hamza_symbols.iter().any(|row| row.copy_symbol.as_deref() == Some("أ")));
    assert!(hamza_symbols.iter().any(|row| row.copy_symbol.as_deref() == Some("ا")));

    Ok(())
}

#[laravel::test]
async fn manuscript_copy_symbol_is_unique_per_work_code_including_soft_deleted_rows(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let mut existing = Manuscript::factory()
        .titled("Existing copy")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(existing {
        work_code: Some("MS-GRP".to_owned())
    })
    .await?;

    app.post("/manuscripts")
        .acting_as(&user)
        .form([
            ("title", "Duplicate copy"),
            ("work_code", "MS-GRP"),
            ("copy_symbol", "أ"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"])
        .assert_invalid_messages(&[("copy_symbol", "رمز النسخة مستخدم مسبقًا داخل نفس المصنف.")]);
    assert!(
        Manuscript::first_where(Manuscript::title.eq("Duplicate copy"))
            .await?
            .is_none()
    );

    app.post("/manuscripts")
        .acting_as(&user)
        .form([
            ("title", "Other work copy"),
            ("work_code", "MS-OTHER"),
            ("copy_symbol", "أ"),
        ])
        .await
        .assert_redirect();
    let other = Manuscript::first_where(Manuscript::title.eq("Other work copy"))
        .await?
        .expect("the copy under another work code was stored");
    assert_eq!(other.copy_symbol.as_deref(), Some("أ"));

    for title in ["Null symbol one", "Null symbol two"] {
        app.post("/manuscripts")
            .acting_as(&user)
            .form([("title", title), ("work_code", "MS-NULL"), ("copy_symbol", "")])
            .await
            .assert_redirect();
    }
    let null_symbols = Manuscript::query()
        .filter(Manuscript::work_code.eq("MS-NULL"))
        .get()
        .await?;
    assert_eq!(null_symbols.len(), 2);
    assert!(null_symbols.iter().all(|manuscript| manuscript.copy_symbol.is_none()));

    update!(existing {
        deleted_at: Some(laravel::now())
    })
    .await?;
    app.post("/manuscripts")
        .acting_as(&user)
        .form([
            ("title", "Reuses deleted symbol"),
            ("work_code", "MS-GRP"),
            ("copy_symbol", "  أ  "),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"])
        .assert_invalid_messages(&[("copy_symbol", "رمز النسخة مستخدم مسبقًا داخل نفس المصنف.")]);
    assert!(
        Manuscript::first_where(Manuscript::title.eq("Reuses deleted symbol"))
            .await?
            .is_none()
    );

    Ok(())
}

#[laravel::test]
async fn updating_a_manuscript_copy_symbol_enforces_uniqueness_and_supports_partial_updates(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let mut first = Manuscript::factory()
        .titled("First copy")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(first {
        work_code: Some("MS-UPD".to_owned())
    })
    .await?;
    let mut second = Manuscript::factory()
        .titled("Second copy")
        .with_copy_symbol("ب")
        .create()
        .await?;
    update!(second {
        work_code: Some("MS-UPD".to_owned())
    })
    .await?;
    let mut third = Manuscript::factory()
        .titled("Third copy")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(third {
        work_code: Some("MS-OTHER".to_owned())
    })
    .await?;

    let second_uri = format!("/manuscripts/{}", second.id);
    let third_uri = format!("/manuscripts/{}", third.id);

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", "أ")])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"])
        .assert_invalid_messages(&[("copy_symbol", "رمز النسخة مستخدم مسبقًا داخل نفس المصنف.")]);
    assert_eq!(
        Manuscript::find_or_fail(second.id).await?.copy_symbol.as_deref(),
        Some("ب")
    );

    app.patch(&third_uri)
        .acting_as(&user)
        .form([("work_code", "MS-UPD")])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);
    assert_eq!(
        Manuscript::find_or_fail(third.id).await?.work_code.as_deref(),
        Some("MS-OTHER")
    );

    update!(first {
        deleted_at: Some(laravel::now())
    })
    .await?;
    app.patch(&third_uri)
        .acting_as(&user)
        .form([("work_code", "MS-UPD")])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("title", "Second renamed")])
        .await
        .assert_redirect_to(format!("/manuscripts/{}", second.id));
    let renamed = Manuscript::find_or_fail(second.id).await?;
    assert_eq!(renamed.title, "Second renamed");
    assert_eq!(renamed.copy_symbol.as_deref(), Some("ب"));

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("work_code", "MS-UPD"), ("copy_symbol", "ب")])
        .await
        .assert_redirect_to(format!("/manuscripts/{}", second.id));
    assert_eq!(
        Manuscript::find_or_fail(second.id).await?.copy_symbol.as_deref(),
        Some("ب")
    );

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", "ج")])
        .await
        .assert_redirect_to(format!("/manuscripts/{}", second.id));
    assert_eq!(
        Manuscript::find_or_fail(second.id).await?.copy_symbol.as_deref(),
        Some("ج")
    );

    let patch_too_long = "ب".repeat(21);
    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", patch_too_long.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["copy_symbol"]);
    assert_eq!(
        Manuscript::find_or_fail(second.id).await?.copy_symbol.as_deref(),
        Some("ج")
    );

    app.patch(&second_uri)
        .acting_as(&user)
        .form([("copy_symbol", "   ")])
        .await
        .assert_redirect_to(format!("/manuscripts/{}", second.id));
    let cleared = Manuscript::find_or_fail(second.id).await?;
    assert_eq!(cleared.copy_symbol, None);
    assert_eq!(cleared.work_code.as_deref(), Some("MS-UPD"));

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
        copy_symbol: Some("أ".to_owned()),
        original_title: Some("كتاب الشفاء الأصلي".to_owned()),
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
        work_code: Some("SHIFA-1".to_owned()),
        copy_symbol: Some("ب".to_owned()),
        original_title: Some("نسخة الشفاء الأصلية".to_owned()),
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
        .equals("manuscript.copy_symbol", "أ")
        .equals("manuscript.original_title", "كتاب الشفاء الأصلي")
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
        .equals("siblings.0.copy_symbol", "ب")
        .equals("siblings.0.original_title", "نسخة الشفاء الأصلية")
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
