use app::models::{Audio, Author, Book, ContentNode, Manuscript, Seriable, Series, User, UserRole, Video};
use laravel::model::{joined, update};
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_series(app: Application) {
    app.get("/series").await.assert_redirect_to("/login");
    app.post("/series")
        .form([("title", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_series_and_filters_by_search(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Series::factory().titled("Al-Maktaba").create().await?;
    Series::factory().titled("Al-Qanun").create().await?;
    let mut deleted = Series::factory().titled("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/series").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Series/Index")
        .equals("series.total", 2)
        .equals("series.data.0.title", "Al-Maktaba")
        .equals("series.data.1.title", "Al-Qanun")
        .missing("series.data.2");

    let filtered = app.get("/series?q=Maktaba").acting_as(&user).await;
    filtered
        .assert_ok()
        .assert_inertia()
        .equals("series.total", 1)
        .equals("series.data.0.title", "Al-Maktaba");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_series_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/series/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/series/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Series/Create");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let author = Author::factory().named("Ibn Sina").create().await?;
    let parent = Series::factory().titled("Root").create().await?;
    let author_id = author.id.to_string();
    let parent_id = parent.id.to_string();

    let response = app
        .post("/series")
        .acting_as(&user)
        .form([
            ("title", "Al-Maktaba"),
            ("description", "A series of works"),
            ("author_id", author_id.as_str()),
            ("parent_id", parent_id.as_str()),
            ("kind", "program"),
            ("order_column", "3"),
        ])
        .await;

    let series = Series::first_where(Series::title.eq("Al-Maktaba"))
        .await?
        .expect("the series was stored");

    response.assert_redirect_to(format!("/series/{}", series.id));
    assert_eq!(series.slug.as_deref(), Some("al-maktaba"));
    assert_eq!(series.author_id, Some(author.id));
    assert_eq!(series.parent_id, Some(parent.id));
    assert_eq!(series.kind.as_deref(), Some("program"));
    assert_eq!(series.order_column, 3);
    assert_eq!(series.description.as_deref(), Some("A series of works"));

    Ok(())
}

#[laravel::test]
async fn a_repeated_title_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/series")
            .acting_as(&user)
            .form([("title", "Al-Maktaba")])
            .await
            .assert_redirect();
    }

    let slugs: Vec<String> = Series::query()
        .filter(Series::title.eq("Al-Maktaba"))
        .order_by(Series::slug)
        .pluck(Series::slug)
        .await?
        .into_iter()
        .flatten()
        .collect();

    assert_eq!(slugs, ["al-maktaba", "al-maktaba-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_series_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let long_kind = "k".repeat(51);

    app.post("/series")
        .acting_as(&user)
        .form([
            ("title", ""),
            ("author_id", "00000000-0000-0000-0000-000000000000"),
            ("parent_id", "00000000-0000-0000-0000-000000000000"),
            ("kind", long_kind.as_str()),
            ("order_column", "-1"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["title", "author_id", "parent_id", "kind", "order_column"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let parent = Series::factory().titled("Parent").create().await?;
    let mut series = Series::factory().titled("Al-Maktaba").create().await?;
    update!(series {
        parent_id: Some(parent.id),
        kind: Some("program".to_owned()),
    })
    .await?;
    let mut child = Series::factory().titled("Child").create().await?;
    update!(child {
        parent_id: Some(series.id)
    })
    .await?;

    app.get(format!("/series/{}", series.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Series/Show")
        .equals("series.title", "Al-Maktaba")
        .equals("series.kind", "program")
        .equals("parent.title", "Parent")
        .has_count("children", 1)
        .equals("children.0.title", "Child");

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_linked_contents_and_attach_options(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let mut series = Series::factory().titled("Al-Maktaba").create().await?;
    let book = Book::factory().titled("Al-Shifa").create().await?;
    let manuscript = Manuscript::factory().titled("Risala").create().await?;
    let audio = Audio::factory().titled("Lesson").create().await?;
    let video = Video::factory().titled("Lecture").create().await?;
    let mut hidden = Book::factory().titled("Hidden").create().await?;
    ContentNode::factory().create().await?;

    series
        .books()
        .attach((&book, joined!(Seriable { position: Some(1) })))
        .await?;
    series
        .manuscripts()
        .attach((&manuscript, joined!(Seriable { position: Some(2) })))
        .await?;
    series
        .audios()
        .attach((&audio, joined!(Seriable { position: Some(3) })))
        .await?;
    series
        .videos()
        .attach((&video, joined!(Seriable { position: Some(4) })))
        .await?;
    series
        .books()
        .attach((&hidden, joined!(Seriable { position: Some(5) })))
        .await?;
    update!(hidden {
        deleted_at: laravel::now()
    })
    .await?;
    update!(series { items_count: 5 }).await?;

    app.get(format!("/series/{}", series.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Series/Show")
        .equals("series.title", "Al-Maktaba")
        .equals("series.items_count", 5)
        .has_count("series.books", 1)
        .equals("series.books.0.title", "Al-Shifa")
        .equals("series.manuscripts.0.title", "Risala")
        .equals("series.audios.0.title", "Lesson")
        .equals("series.videos.0.title", "Lecture")
        .has_count("entities", 4)
        .equals("entities.0.entity_type", "book")
        .equals("entities.0.label", "Al-Shifa")
        .equals("entities.1.entity_type", "manuscript")
        .equals("entities.2.entity_type", "audio")
        .equals("entities.3.entity_type", "video")
        .missing("entities.4");

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_series_and_author_options(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let parent = Series::factory().titled("Parent").create().await?;
    let mut series = Series::factory().titled("Al-Maktaba").create().await?;
    update!(series {
        parent_id: Some(parent.id)
    })
    .await?;
    let mut child = Series::factory().titled("Child").create().await?;
    update!(child {
        parent_id: Some(series.id)
    })
    .await?;
    Series::factory().titled("Other").create().await?;
    Author::factory().named("Ibn Sina").create().await?;

    app.get(format!("/series/{}/edit", series.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Series/Edit")
        .equals("series.title", "Al-Maktaba")
        .equals("authors.0.label", "Ibn Sina")
        .equals("parents.0.label", "Other")
        .equals("parents.1.label", "Parent")
        .missing("parents.2");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let series = Series::factory().titled("Old").create().await?;
    let parent = Series::factory().titled("Parent").create().await?;
    let author = Author::factory().named("Al Kindi").create().await?;
    let author_id = author.id.to_string();
    let parent_id = parent.id.to_string();
    let original_slug = series.slug.clone();

    app.patch(format!("/series/{}", series.id))
        .acting_as(&user)
        .form([
            ("title", "New"),
            ("author_id", author_id.as_str()),
            ("parent_id", parent_id.as_str()),
            ("kind", "collection"),
            ("order_column", "7"),
        ])
        .await
        .assert_redirect_to(format!("/series/{}", series.id));

    let updated = Series::find_or_fail(series.id).await?;
    assert_eq!(updated.title, "New");
    assert_eq!(updated.author_id, Some(author.id));
    assert_eq!(updated.parent_id, Some(parent.id));
    assert_eq!(updated.kind.as_deref(), Some("collection"));
    assert_eq!(updated.order_column, 7);
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn updating_a_series_rejects_self_and_descendant_parents(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let root = Series::factory().titled("Root").create().await?;
    let mut child = Series::factory().titled("Child").create().await?;
    update!(child {
        parent_id: Some(root.id)
    })
    .await?;
    let mut grandchild = Series::factory().titled("Grandchild").create().await?;
    update!(grandchild {
        parent_id: Some(child.id)
    })
    .await?;

    let root_id = root.id.to_string();
    app.patch(format!("/series/{}", root.id))
        .acting_as(&user)
        .form([("title", "Root"), ("parent_id", root_id.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["parent_id"]);

    let grandchild_id = grandchild.id.to_string();
    app.patch(format!("/series/{}", root.id))
        .acting_as(&user)
        .form([("title", "Root"), ("parent_id", grandchild_id.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["parent_id"]);

    assert_eq!(Series::find_or_fail(root.id).await?.parent_id, None);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let series = Series::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/series/{}", series.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/series/{}", series.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/series");

    let deleted = Series::find_or_fail(series.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/series/{}", series.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let series = Series::factory().create().await?;
    let uri = format!("/series/{}", series.id);

    app.post("/series")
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
async fn chief_editors_can_bulk_delete_series(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let first = Series::factory().create().await?;
    let second = Series::factory().create().await?;
    let kept = Series::factory().create().await?;

    app.post("/series/bulk-destroy")
        .acting_as(&chief)
        .form(vec![("ids[]", first.id.to_string()), ("ids[]", second.id.to_string())])
        .await
        .assert_redirect_to("/series");

    assert!(Series::find_or_fail(first.id).await?.deleted_at.is_some());
    assert!(Series::find_or_fail(second.id).await?.deleted_at.is_some());
    assert!(Series::find_or_fail(kept.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn researchers_cannot_bulk_delete_series(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Series::factory().create().await?;

    app.post("/series/bulk-destroy")
        .acting_as(&researcher)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_status(403);

    assert!(Series::find_or_fail(item.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn a_curator_can_attach_entities_to_a_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let series = Series::factory().create().await?;
    let book = Book::factory().create().await?;
    let audio = Audio::factory().create().await?;
    let series_id = series.id.to_string();
    let book_id = book.id.to_string();
    let audio_id = audio.id.to_string();

    app.post(format!("/series/{}/entities", series.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": book_id.as_str(), "position": 3 }))
        .await
        .assert_ok()
        .assert_json(json!({
            "success": true,
            "series_id": series_id.as_str(),
            "entity_id": book_id.as_str(),
            "message": "تمت إضافة العنصر إلى السلسلة بنجاح",
        }));

    let attached = series.books().joined().get().await?;
    assert_eq!(attached.len(), 1);
    assert_eq!(attached[0].id, book.id);
    assert_eq!(attached[0].join.position, Some(3));
    assert_eq!(Series::find_or_fail(series.id).await?.items_count, 1);

    // Attaching the same entity again is a no-op rather than a duplicate-key error.
    app.post(format!("/series/{}/entities", series.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": book_id.as_str() }))
        .await
        .assert_ok()
        .assert_json(json!({
            "success": true,
            "series_id": series_id.as_str(),
            "entity_id": book_id.as_str(),
            "message": "العنصر مضاف إلى السلسلة مسبقاً.",
        }));
    assert_eq!(series.books().get().await?.len(), 1);
    assert_eq!(Series::find_or_fail(series.id).await?.items_count, 1);

    // Without an explicit position, the stored position stays NULL (undecided).
    app.post(format!("/series/{}/entities", series.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "audio", "entity_id": audio_id.as_str() }))
        .await
        .assert_ok()
        .assert_json(json!({
            "success": true,
            "series_id": series_id.as_str(),
            "entity_id": audio_id.as_str(),
            "message": "تمت إضافة العنصر إلى السلسلة بنجاح",
        }));
    let audios = series.audios().joined().get().await?;
    assert_eq!(audios.len(), 1);
    assert_eq!(audios[0].join.position, None);

    assert_eq!(Series::find_or_fail(series.id).await?.items_count, 2);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_attach_entities_to_a_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let series = Series::factory().create().await?;
    let book = Book::factory().create().await?;
    let book_id = book.id.to_string();

    app.post(format!("/series/{}/entities", series.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": book_id.as_str() }))
        .await
        .assert_forbidden();

    assert_eq!(series.books().get().await?.len(), 0);
    assert_eq!(Series::find_or_fail(series.id).await?.items_count, 0);

    Ok(())
}

#[laravel::test]
async fn attaching_an_unknown_entity_to_a_series_is_rejected(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let series = Series::factory().create().await?;
    let book = Book::factory().create().await?;
    let book_id = book.id.to_string();
    let ghost = laravel::str::Uuid::from_u128(1).to_string();
    let mut hidden = Book::factory().create().await?;
    let hidden_id = hidden.id.to_string();
    update!(hidden {
        deleted_at: laravel::now()
    })
    .await?;

    app.post(format!("/series/{}/entities", series.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": ghost.as_str() }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["entity_id"]);

    app.post(format!("/series/{}/entities", series.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": hidden_id.as_str() }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["entity_id"]);

    app.post(format!("/series/{}/entities", series.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["entity_id"]);

    app.post(format!("/series/{}/entities", series.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "scroll", "entity_id": book_id.as_str() }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["entity_type"]);

    assert_eq!(series.books().get().await?.len(), 0);
    assert_eq!(Series::find_or_fail(series.id).await?.items_count, 0);

    Ok(())
}
