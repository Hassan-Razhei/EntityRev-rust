use app::models::{Booker, BookerType, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_bookers(app: Application) {
    app.get("/bookers").await.assert_redirect_to("/login");
    app.post("/bookers")
        .form([("name", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_bookers_and_filters_by_search_and_type(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Booker::factory().named("Ibn Sina").create().await?;
    Booker::factory()
        .named("Al Kindi")
        .of_type(BookerType::Organization)
        .create()
        .await?;
    let mut deleted = Booker::factory().named("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let page = app.get("/bookers").acting_as(&user).await.assert_ok().assert_inertia();
    page.component("Bookers/Index")
        .equals("bookers.total", 2)
        .equals("bookers.data.0.name", "Al Kindi")
        .equals("bookers.data.0.booker_type", "organization")
        .equals("bookers.data.1.name", "Ibn Sina")
        .missing("bookers.data.2");

    app.get("/bookers?q=Ibn")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("bookers.total", 1)
        .equals("bookers.data.0.name", "Ibn Sina");

    app.get("/bookers?booker_type=organization")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("bookers.total", 1)
        .equals("bookers.data.0.name", "Al Kindi");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/bookers/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/bookers/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Bookers/Create")
        .equals("types.0.value", "person");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_booker(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    let response = app
        .post("/bookers")
        .acting_as(&user)
        .form([
            ("name", "Ibn Sina"),
            ("full_name", "Abu Ali al-Husayn ibn Sina"),
            ("booker_type", "person"),
            ("death_hijri_year", "428"),
            ("country", "Persia"),
        ])
        .await;

    let booker = Booker::first_where(Booker::name.eq("Ibn Sina"))
        .await?
        .expect("the booker was stored");

    response.assert_redirect_to(format!("/bookers/{}", booker.id));
    assert_eq!(booker.slug, "ibn-sina");
    assert_eq!(booker.booker_type, BookerType::Person);
    assert_eq!(booker.death_hijri_year, Some(428));
    assert_eq!(booker.country.as_deref(), Some("Persia"));

    Ok(())
}

#[laravel::test]
async fn a_canonical_urn_must_be_unique(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let urn = "urn:entityrev:booker:1";
    let mut existing = Booker::factory().create().await?;
    update!(existing {
        canonical_urn: Some(urn.to_owned())
    })
    .await?;

    app.post("/bookers")
        .acting_as(&user)
        .form([("name", "Second"), ("canonical_urn", urn)])
        .await
        .assert_redirect()
        .assert_invalid(&["canonical_urn"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_booker_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/bookers")
        .acting_as(&user)
        .form([("name", ""), ("death_hijri_year", "2000")])
        .await
        .assert_redirect()
        .assert_invalid(&["name", "death_hijri_year"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_booker(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let booker = Booker::factory().named("Ibn Sina").create().await?;

    app.get(format!("/bookers/{}", booker.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Bookers/Show")
        .equals("booker.name", "Ibn Sina")
        .equals("booker.slug", booker.slug);

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_booker(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let booker = Booker::factory().named("Ibn Sina").create().await?;

    app.get(format!("/bookers/{}/edit", booker.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Bookers/Edit")
        .equals("booker.name", "Ibn Sina");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_booker(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let booker = Booker::factory().named("Old").create().await?;
    let original_slug = booker.slug.clone();

    app.patch(format!("/bookers/{}", booker.id))
        .acting_as(&user)
        .form([("name", "New"), ("booker_type", "committee"), ("country", "Egypt")])
        .await
        .assert_redirect_to(format!("/bookers/{}", booker.id));

    let updated = Booker::find_or_fail(booker.id).await?;
    assert_eq!(updated.name, "New");
    assert_eq!(updated.booker_type, BookerType::Committee);
    assert_eq!(updated.country.as_deref(), Some("Egypt"));
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_booker(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let booker = Booker::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/bookers/{}", booker.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/bookers/{}", booker.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/bookers");

    let deleted = Booker::find_or_fail(booker.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/bookers/{}", booker.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_bookers(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let booker = Booker::factory().create().await?;
    let uri = format!("/bookers/{}", booker.id);

    app.post("/bookers")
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
async fn chief_editors_can_bulk_delete_bookers(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let first = Booker::factory().create().await?;
    let second = Booker::factory().create().await?;
    let kept = Booker::factory().create().await?;

    app.post("/bookers/bulk-destroy")
        .acting_as(&chief)
        .form(vec![("ids[]", first.id.to_string()), ("ids[]", second.id.to_string())])
        .await
        .assert_redirect_to("/bookers");

    assert!(Booker::find_or_fail(first.id).await?.deleted_at.is_some());
    assert!(Booker::find_or_fail(second.id).await?.deleted_at.is_some());
    assert!(Booker::find_or_fail(kept.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn researchers_cannot_bulk_delete_bookers(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Booker::factory().create().await?;

    app.post("/bookers/bulk-destroy")
        .acting_as(&researcher)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_status(403);

    assert!(Booker::find_or_fail(item.id).await?.deleted_at.is_none());

    Ok(())
}
