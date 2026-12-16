use app::models::{Shelf, User, UserRole};
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_shelves(app: Application) {
    app.get("/shelves").await.assert_redirect_to("/login");
    app.post("/shelves")
        .form([("name", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_shelves_and_filters_by_search(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Shelf::factory()
        .named("Alpha")
        .at("National Library", "S-1")
        .create()
        .await?;
    Shelf::factory()
        .named("Beta")
        .at("University Library", "S-2")
        .create()
        .await?;

    let page = app.get("/shelves").acting_as(&user).await.assert_ok().assert_inertia();
    page.component("Shelves/Index")
        .equals("shelves.total", 2)
        .equals("shelves.data.0.name", "Alpha")
        .equals("shelves.data.0.library_name", "National Library")
        .missing("shelves.data.2");

    app.get("/shelves?q=University")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("shelves.total", 1)
        .equals("shelves.data.0.name", "Beta");

    app.get("/shelves?q=S-1")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("shelves.total", 1)
        .equals("shelves.data.0.name", "Alpha");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/shelves/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/shelves/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Shelves/Create");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_shelf(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    let response = app
        .post("/shelves")
        .acting_as(&user)
        .form([
            ("name", "Shelf One"),
            ("library_name", "National Library"),
            ("hall_name", "Manuscripts Hall"),
            ("cabinet_number", "C-12"),
            ("shelf_number", "S-04"),
            ("description", "Rare manuscripts"),
        ])
        .await;

    let shelf = Shelf::first_where(Shelf::name.eq("Shelf One"))
        .await?
        .expect("the shelf was stored");

    response.assert_redirect_to(format!("/shelves/{}", shelf.id));
    assert_eq!(shelf.slug, "shelf-one");
    assert_eq!(shelf.library_name.as_deref(), Some("National Library"));
    assert_eq!(shelf.hall_name.as_deref(), Some("Manuscripts Hall"));
    assert_eq!(shelf.cabinet_number.as_deref(), Some("C-12"));
    assert_eq!(shelf.shelf_number.as_deref(), Some("S-04"));

    Ok(())
}

#[laravel::test]
async fn creating_a_shelf_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/shelves")
        .acting_as(&user)
        .form([("name", "")])
        .await
        .assert_redirect()
        .assert_invalid(&["name"]);

    Ok(())
}

#[laravel::test]
async fn a_shelf_number_must_be_unique(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    Shelf::factory().at("Library", "S-1").create().await?;

    app.post("/shelves")
        .acting_as(&user)
        .form([("name", "Other"), ("shelf_number", "S-1")])
        .await
        .assert_redirect()
        .assert_invalid(&["shelf_number"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_shelf(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let shelf = Shelf::factory()
        .named("Shelf One")
        .at("National Library", "S-04")
        .create()
        .await?;

    app.get(format!("/shelves/{}", shelf.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Shelves/Show")
        .equals("shelf.name", "Shelf One")
        .equals("shelf.library_name", "National Library")
        .equals("shelf.shelf_number", "S-04");

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_shelf(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let shelf = Shelf::factory().named("Shelf One").create().await?;

    app.get(format!("/shelves/{}/edit", shelf.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Shelves/Edit")
        .equals("shelf.name", "Shelf One");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_shelf(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let shelf = Shelf::factory().named("Old").create().await?;
    let original_slug = shelf.slug.clone();

    app.patch(format!("/shelves/{}", shelf.id))
        .acting_as(&user)
        .form([("name", "New"), ("hall_name", "Hall B")])
        .await
        .assert_redirect_to(format!("/shelves/{}", shelf.id));

    let updated = Shelf::find_or_fail(shelf.id).await?;
    assert_eq!(updated.name, "New");
    assert_eq!(updated.hall_name.as_deref(), Some("Hall B"));
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_delete_a_shelf(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let shelf = Shelf::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/shelves/{}", shelf.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/shelves/{}", shelf.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/shelves");

    assert!(Shelf::find(shelf.id).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_shelves(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let shelf = Shelf::factory().create().await?;
    let uri = format!("/shelves/{}", shelf.id);

    app.post("/shelves")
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
async fn chief_editors_can_bulk_delete_shelves(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let first = Shelf::factory().create().await?;
    let second = Shelf::factory().create().await?;
    let kept = Shelf::factory().create().await?;

    app.post("/shelves/bulk-destroy")
        .acting_as(&chief)
        .form(vec![("ids[]", first.id.to_string()), ("ids[]", second.id.to_string())])
        .await
        .assert_redirect_to("/shelves");

    assert!(Shelf::find(first.id).await?.is_none());
    assert!(Shelf::find(second.id).await?.is_none());
    assert!(Shelf::find(kept.id).await?.is_some());

    Ok(())
}

#[laravel::test]
async fn researchers_cannot_bulk_delete_shelves(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Shelf::factory().create().await?;

    app.post("/shelves/bulk-destroy")
        .acting_as(&researcher)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_status(403);

    assert!(Shelf::find(item.id).await?.is_some());

    Ok(())
}
