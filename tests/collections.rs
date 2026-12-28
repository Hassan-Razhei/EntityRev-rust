use app::models::{Audio, Book, Collectable, Collection, ContentNode, Manuscript, User, UserRole, Video};
use laravel::model::{joined, update};
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_collections(app: Application) {
    app.get("/collections").await.assert_redirect_to("/login");
    app.post("/collections")
        .form([("name", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_collections_with_their_owner(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Collection::factory().named("Al-Maktaba").create().await?;
    Collection::factory().named("Al-Qanun").create().await?;
    let mut deleted = Collection::factory().named("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/collections").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Collections/Index")
        .equals("collections.total", 2)
        .equals("collections.data.0.name", "Al-Maktaba")
        .equals("collections.data.1.name", "Al-Qanun")
        .missing("collections.data.2");

    let filtered = app.get("/collections?q=Qanun").acting_as(&user).await;
    filtered
        .assert_ok()
        .assert_inertia()
        .equals("collections.total", 1)
        .equals("collections.data.0.name", "Al-Qanun");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_collection_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/collections/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/collections/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Collections/Create");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_collection_owned_by_themselves(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    let response = app
        .post("/collections")
        .acting_as(&user)
        .form([
            ("name", "Al-Maktaba"),
            ("description", "A curated collection"),
            ("is_public", "1"),
        ])
        .await;

    let collection = Collection::first_where(Collection::name.eq("Al-Maktaba"))
        .await?
        .expect("the collection was stored");

    response.assert_redirect_to(format!("/collections/{}", collection.id));
    assert_eq!(collection.slug.as_deref(), Some("al-maktaba"));
    assert_eq!(collection.user_id, Some(user.id));
    assert!(collection.is_public);
    assert_eq!(collection.description.as_deref(), Some("A curated collection"));

    Ok(())
}

#[laravel::test]
async fn a_repeated_name_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/collections")
            .acting_as(&user)
            .form([("name", "Al-Maktaba")])
            .await
            .assert_redirect();
    }

    let slugs: Vec<String> = Collection::query()
        .filter(Collection::name.eq("Al-Maktaba"))
        .order_by(Collection::slug)
        .pluck(Collection::slug)
        .await?
        .into_iter()
        .flatten()
        .collect();

    assert_eq!(slugs, ["al-maktaba", "al-maktaba-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_collection_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/collections")
        .acting_as(&user)
        .form([("name", "")])
        .await
        .assert_redirect()
        .assert_invalid(&["name"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_collection(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let collection = Collection::factory().named("Al-Maktaba").create().await?;

    app.get(format!("/collections/{}", collection.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Collections/Show")
        .equals("collection.name", "Al-Maktaba");

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_linked_contents_and_attach_options(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let mut collection = Collection::factory().named("Al-Maktaba").create().await?;
    let book = Book::factory().titled("Al-Shifa").create().await?;
    let manuscript = Manuscript::factory().titled("Risala").create().await?;
    let audio = Audio::factory().titled("Lesson").create().await?;
    let video = Video::factory().titled("Lecture").create().await?;
    let mut hidden = Book::factory().titled("Hidden").create().await?;
    ContentNode::factory().create().await?;

    collection
        .books()
        .attach((
            &book,
            joined!(Collectable {
                order_column: 1,
                added_at: laravel::now(),
            }),
        ))
        .await?;
    collection
        .manuscripts()
        .attach((
            &manuscript,
            joined!(Collectable {
                order_column: 2,
                added_at: laravel::now(),
            }),
        ))
        .await?;
    collection
        .audios()
        .attach((
            &audio,
            joined!(Collectable {
                order_column: 3,
                added_at: laravel::now(),
            }),
        ))
        .await?;
    collection
        .videos()
        .attach((
            &video,
            joined!(Collectable {
                order_column: 4,
                added_at: laravel::now(),
            }),
        ))
        .await?;
    collection
        .books()
        .attach((
            &hidden,
            joined!(Collectable {
                order_column: 5,
                added_at: laravel::now(),
            }),
        ))
        .await?;
    update!(hidden {
        deleted_at: laravel::now()
    })
    .await?;
    update!(collection { items_count: 5 }).await?;

    app.get(format!("/collections/{}", collection.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Collections/Show")
        .equals("collection.name", "Al-Maktaba")
        .equals("collection.items_count", 5)
        .has_count("collection.books", 1)
        .equals("collection.books.0.title", "Al-Shifa")
        .equals("collection.manuscripts.0.title", "Risala")
        .equals("collection.audios.0.title", "Lesson")
        .equals("collection.videos.0.title", "Lecture")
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
async fn the_edit_form_is_filled_with_the_collection(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let collection = Collection::factory().named("Al-Maktaba").create().await?;

    app.get(format!("/collections/{}/edit", collection.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Collections/Edit")
        .equals("collection.name", "Al-Maktaba");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_collection(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let collection = Collection::factory().named("Old").create().await?;
    let original_slug = collection.slug.clone();

    app.patch(format!("/collections/{}", collection.id))
        .acting_as(&user)
        .form([("name", "New"), ("is_public", "1")])
        .await
        .assert_redirect_to("/collections");

    let updated = Collection::find_or_fail(collection.id).await?;
    assert_eq!(updated.name, "New");
    assert!(updated.is_public);
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_collection(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let collection = Collection::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/collections/{}", collection.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/collections/{}", collection.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/collections");

    let deleted = Collection::find_or_fail(collection.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/collections/{}", collection.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_collections(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let collection = Collection::factory().create().await?;
    let uri = format!("/collections/{}", collection.id);

    app.post("/collections")
        .acting_as(&user)
        .form([("name", "Nope")])
        .await
        .assert_status(403);
    app.patch(&uri)
        .acting_as(&user)
        .form([("name", "Nope")])
        .await
        .assert_status(403);
    app.delete(&uri).acting_as(&user).await.assert_status(403);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_attach_entities_to_a_collection(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let collection = Collection::factory().create().await?;
    let book = Book::factory().create().await?;
    let collection_id = collection.id.to_string();
    let book_id = book.id.to_string();

    app.post(format!("/collections/{}/entities", collection.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": book_id.as_str() }))
        .await
        .assert_ok()
        .assert_json(json!({
            "success": true,
            "collection_id": collection_id.as_str(),
            "entity_id": book_id.as_str(),
            "message": "تمت إضافة العنصر إلى المجموعة بنجاح",
        }));

    let attached = collection.books().joined().get().await?;
    assert_eq!(attached.len(), 1);
    assert_eq!(attached[0].id, book.id);
    assert_eq!(attached[0].join.order_column, 1);
    assert_eq!(Collection::find_or_fail(collection.id).await?.items_count, 1);

    // Attaching the same entity again is a no-op rather than a duplicate-key error.
    app.post(format!("/collections/{}/entities", collection.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": book_id.as_str() }))
        .await
        .assert_ok()
        .assert_json(json!({
            "success": true,
            "collection_id": collection_id.as_str(),
            "entity_id": book_id.as_str(),
            "message": "العنصر مضاف إلى المجموعة مسبقاً.",
        }));
    assert_eq!(collection.books().get().await?.len(), 1);
    assert_eq!(Collection::find_or_fail(collection.id).await?.items_count, 1);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_attach_entities_to_a_collection(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let collection = Collection::factory().create().await?;
    let book = Book::factory().create().await?;
    let book_id = book.id.to_string();

    app.post(format!("/collections/{}/entities", collection.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": book_id.as_str() }))
        .await
        .assert_forbidden();

    assert_eq!(collection.books().get().await?.len(), 0);
    assert_eq!(Collection::find_or_fail(collection.id).await?.items_count, 0);

    Ok(())
}

#[laravel::test]
async fn attaching_an_unknown_entity_to_a_collection_is_rejected(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let collection = Collection::factory().create().await?;
    let book = Book::factory().create().await?;
    let book_id = book.id.to_string();
    let ghost = laravel::str::Uuid::from_u128(1).to_string();
    let mut hidden = Book::factory().create().await?;
    let hidden_id = hidden.id.to_string();
    update!(hidden {
        deleted_at: laravel::now()
    })
    .await?;

    app.post(format!("/collections/{}/entities", collection.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": ghost.as_str() }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["entity_id"]);

    app.post(format!("/collections/{}/entities", collection.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": hidden_id.as_str() }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["entity_id"]);

    app.post(format!("/collections/{}/entities", collection.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "book" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["entity_id"]);

    app.post(format!("/collections/{}/entities", collection.id))
        .acting_as(&user)
        .json(json!({ "entity_type": "scroll", "entity_id": book_id.as_str() }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["entity_type"]);

    assert_eq!(collection.books().get().await?.len(), 0);
    assert_eq!(Collection::find_or_fail(collection.id).await?.items_count, 0);

    Ok(())
}

#[laravel::test]
async fn collection_updates_and_deletes_return_to_the_cockpit(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let collection = Collection::factory().named("Al-Maktaba").create().await?;
    let cockpit = "/superadmin/dashboard?page=2#collections";

    app.patch(format!("/collections/{}", collection.id))
        .acting_as(&user)
        .header("x-cockpit-return-to", cockpit)
        .form([("name", "Al-Maktaba Al-Jadida")])
        .await
        .assert_redirect_to(cockpit);

    app.delete(format!("/collections/{}", collection.id))
        .acting_as(&user)
        .header("x-cockpit-return-to", cockpit)
        .await
        .assert_redirect_to(cockpit);

    Ok(())
}
