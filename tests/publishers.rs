use app::models::{Publisher, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_publishers(app: Application) {
    app.get("/publishers").await.assert_redirect_to("/login");
    app.post("/publishers")
        .form([("name", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_publishers_and_filters_by_search(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Publisher::factory().named("Dar al-Ma'rifah").create().await?;
    Publisher::factory().named("Al-Resalah").create().await?;
    let mut deleted = Publisher::factory().named("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/publishers").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Publishers/Index")
        .equals("publishers.total", 2)
        .equals("publishers.data.0.name", "Al-Resalah")
        .equals("publishers.data.1.name", "Dar al-Ma'rifah")
        .missing("publishers.data.2");

    let filtered = app.get("/publishers?q=Resalah").acting_as(&user).await;
    filtered
        .assert_ok()
        .assert_inertia()
        .equals("publishers.total", 1)
        .equals("publishers.data.0.name", "Al-Resalah");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_publisher_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/publishers/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/publishers/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Publishers/Create");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_publisher(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    let response = app
        .post("/publishers")
        .acting_as(&user)
        .form([
            ("name", "Dar al-Ma'rifah"),
            ("country_code", "SA"),
            ("city", "Riyadh"),
            ("website_url", "https://example.com"),
            ("establishment_year", "1950"),
            ("is_academic", "1"),
        ])
        .await;

    let publisher = Publisher::first_where(Publisher::name.eq("Dar al-Ma'rifah"))
        .await?
        .expect("the publisher was stored");

    response.assert_redirect_to(format!("/publishers/{}", publisher.id));
    assert_eq!(publisher.slug, "dar-al-marifah");
    assert_eq!(publisher.country_code.as_deref(), Some("SA"));
    assert_eq!(publisher.city.as_deref(), Some("Riyadh"));
    assert_eq!(publisher.establishment_year, Some(1950));
    assert!(publisher.is_academic);

    Ok(())
}

#[laravel::test]
async fn a_repeated_name_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/publishers")
            .acting_as(&user)
            .form([("name", "Dar al-Ma'rifah")])
            .await
            .assert_redirect();
    }

    let slugs = Publisher::query()
        .filter(Publisher::name.eq("Dar al-Ma'rifah"))
        .order_by(Publisher::slug)
        .pluck(Publisher::slug)
        .await?;

    assert_eq!(slugs, ["dar-al-marifah", "dar-al-marifah-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_publisher_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/publishers")
        .acting_as(&user)
        .form([
            ("name", ""),
            ("country_code", "SAUD"),
            ("website_url", "not-a-url"),
            ("establishment_year", "0"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["name", "country_code", "website_url", "establishment_year"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_publisher(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let publisher = Publisher::factory().named("Dar al-Ma'rifah").create().await?;

    app.get(format!("/publishers/{}", publisher.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Publishers/Show")
        .equals("publisher.name", "Dar al-Ma'rifah")
        .equals("publisher.slug", publisher.slug);

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_publisher(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let publisher = Publisher::factory().named("Dar al-Ma'rifah").create().await?;

    app.get(format!("/publishers/{}/edit", publisher.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Publishers/Edit")
        .equals("publisher.name", "Dar al-Ma'rifah");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_publisher(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let publisher = Publisher::factory().named("Old").create().await?;
    let original_slug = publisher.slug.clone();

    app.patch(format!("/publishers/{}", publisher.id))
        .acting_as(&user)
        .form([("name", "New"), ("city", "Beirut"), ("is_academic", "1")])
        .await
        .assert_redirect_to(format!("/publishers/{}", publisher.id));

    let updated = Publisher::find_or_fail(publisher.id).await?;
    assert_eq!(updated.name, "New");
    assert_eq!(updated.city.as_deref(), Some("Beirut"));
    assert!(updated.is_academic);
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_publisher(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let publisher = Publisher::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/publishers/{}", publisher.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/publishers/{}", publisher.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/publishers");

    let deleted = Publisher::find_or_fail(publisher.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/publishers/{}", publisher.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_publishers(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let publisher = Publisher::factory().create().await?;
    let uri = format!("/publishers/{}", publisher.id);

    app.post("/publishers")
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
async fn chief_editors_can_bulk_delete_publishers(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let first = Publisher::factory().create().await?;
    let second = Publisher::factory().create().await?;
    let kept = Publisher::factory().create().await?;

    app.post("/publishers/bulk-destroy")
        .acting_as(&chief)
        .form(vec![("ids[]", first.id.to_string()), ("ids[]", second.id.to_string())])
        .await
        .assert_redirect_to("/publishers");

    assert!(Publisher::find_or_fail(first.id).await?.deleted_at.is_some());
    assert!(Publisher::find_or_fail(second.id).await?.deleted_at.is_some());
    assert!(Publisher::find_or_fail(kept.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn researchers_cannot_bulk_delete_publishers(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Publisher::factory().create().await?;

    app.post("/publishers/bulk-destroy")
        .acting_as(&researcher)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_status(403);

    assert!(Publisher::find_or_fail(item.id).await?.deleted_at.is_none());

    Ok(())
}
