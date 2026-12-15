use app::models::{Author, Series, User, UserRole};
use laravel::model::update;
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
    let author_id = author.id.to_string();

    let response = app
        .post("/series")
        .acting_as(&user)
        .form([
            ("title", "Al-Maktaba"),
            ("description", "A series of works"),
            ("author_id", author_id.as_str()),
            ("order_column", "3"),
        ])
        .await;

    let series = Series::first_where(Series::title.eq("Al-Maktaba"))
        .await?
        .expect("the series was stored");

    response.assert_redirect_to(format!("/series/{}", series.id));
    assert_eq!(series.slug.as_deref(), Some("al-maktaba"));
    assert_eq!(series.author_id, Some(author.id));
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

    app.post("/series")
        .acting_as(&user)
        .form([
            ("title", ""),
            ("author_id", "00000000-0000-0000-0000-000000000000"),
            ("order_column", "-1"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["title", "author_id", "order_column"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let series = Series::factory().titled("Al-Maktaba").create().await?;

    app.get(format!("/series/{}", series.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Series/Show")
        .equals("series.title", "Al-Maktaba");

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_series_and_author_options(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let series = Series::factory().titled("Al-Maktaba").create().await?;
    Author::factory().named("Ibn Sina").create().await?;

    app.get(format!("/series/{}/edit", series.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Series/Edit")
        .equals("series.title", "Al-Maktaba")
        .equals("authors.0.label", "Ibn Sina");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let series = Series::factory().titled("Old").create().await?;
    let author = Author::factory().named("Al Kindi").create().await?;
    let author_id = author.id.to_string();
    let original_slug = series.slug.clone();

    app.patch(format!("/series/{}", series.id))
        .acting_as(&user)
        .form([
            ("title", "New"),
            ("author_id", author_id.as_str()),
            ("order_column", "7"),
        ])
        .await
        .assert_redirect_to(format!("/series/{}", series.id));

    let updated = Series::find_or_fail(series.id).await?;
    assert_eq!(updated.title, "New");
    assert_eq!(updated.author_id, Some(author.id));
    assert_eq!(updated.order_column, 7);
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_series(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let series = Series::factory().create().await?;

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
