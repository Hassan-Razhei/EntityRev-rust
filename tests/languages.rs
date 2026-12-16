use app::models::{Book, Language, LanguageDirection, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_languages(app: Application) {
    app.get("/languages").await.assert_redirect_to("/login");
    app.post("/languages")
        .form([("code", "xx"), ("name_arabic", "Hidden"), ("name_native", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_languages_and_filters_by_search_and_direction(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Language::factory().coded("ar").named("Arabic").create().await?;
    let mut english = Language::factory().coded("en").named("English").create().await?;
    update!(english {
        direction: LanguageDirection::Ltr
    })
    .await?;

    let page = app
        .get("/languages")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia();
    page.component("Languages/Index")
        .equals("languages.total", 2)
        .equals("languages.data.0.code", "ar")
        .equals("languages.data.0.name_arabic", "Arabic")
        .missing("languages.data.2");

    app.get("/languages?q=English")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("languages.total", 1)
        .equals("languages.data.0.code", "en");

    app.get("/languages?direction=ltr")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("languages.total", 1)
        .equals("languages.data.0.code", "en");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/languages/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/languages/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Languages/Create")
        .equals("directions.0.value", "rtl")
        .equals("directions.1.value", "ltr");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_language(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    let response = app
        .post("/languages")
        .acting_as(&user)
        .form([("code", "ar"), ("name_arabic", "العربية"), ("name_native", "العربية")])
        .await;

    let language = Language::first_where(Language::code.eq("ar"))
        .await?
        .expect("the language was stored");

    response.assert_redirect_to(format!("/languages/{}", language.id));
    assert_eq!(language.name_arabic, "العربية");
    assert_eq!(language.direction, LanguageDirection::Rtl);
    assert!(language.is_active);

    Ok(())
}

#[laravel::test]
async fn a_language_code_must_be_unique(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    Language::factory().coded("ar").named("العربية").create().await?;

    app.post("/languages")
        .acting_as(&user)
        .form([("code", "ar"), ("name_arabic", "لغة أخرى"), ("name_native", "Other")])
        .await
        .assert_redirect()
        .assert_invalid(&["code"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_counts_the_language_usage(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let language = Language::factory().coded("ar").named("العربية").create().await?;
    let mut book = Book::factory().create().await?;
    update!(book {
        original_language_id: Some(language.id)
    })
    .await?;

    app.get(format!("/languages/{}", language.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Languages/Show")
        .equals("language.code", "ar")
        .equals("usage.books", 1)
        .equals("usage.audios", 0);

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_language(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let language = Language::factory().coded("ar").named("العربية").create().await?;

    app.get(format!("/languages/{}/edit", language.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Languages/Edit")
        .equals("language.code", "ar")
        .equals("language.name_arabic", "العربية");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_language(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let language = Language::factory().coded("ar").named("العربية").create().await?;

    app.patch(format!("/languages/{}", language.id))
        .acting_as(&user)
        .form([
            ("code", "ar"),
            ("name_arabic", "عربي"),
            ("name_native", "Arabic"),
            ("direction", "ltr"),
        ])
        .await
        .assert_redirect_to(format!("/languages/{}", language.id));

    let updated = Language::find_or_fail(language.id).await?;
    assert_eq!(updated.name_arabic, "عربي");
    assert_eq!(updated.name_native, "Arabic");
    assert_eq!(updated.direction, LanguageDirection::Ltr);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_delete_a_language(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let language = Language::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/languages/{}", language.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/languages/{}", language.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/languages");

    assert!(Language::find(language.id).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_languages(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let language = Language::factory().create().await?;
    let uri = format!("/languages/{}", language.id);

    app.post("/languages")
        .acting_as(&user)
        .form([("code", "zz"), ("name_arabic", "Nope"), ("name_native", "Nope")])
        .await
        .assert_status(403);
    app.patch(&uri)
        .acting_as(&user)
        .form([("name_arabic", "Nope")])
        .await
        .assert_status(403);
    app.delete(&uri).acting_as(&user).await.assert_status(403);

    Ok(())
}

#[laravel::test]
async fn chief_editors_can_bulk_delete_languages(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let first = Language::factory().create().await?;
    let second = Language::factory().create().await?;
    let kept = Language::factory().create().await?;

    app.post("/languages/bulk-destroy")
        .acting_as(&chief)
        .form(vec![("ids[]", first.id.to_string()), ("ids[]", second.id.to_string())])
        .await
        .assert_redirect_to("/languages");

    assert!(Language::find(first.id).await?.is_none());
    assert!(Language::find(second.id).await?.is_none());
    assert!(Language::find(kept.id).await?.is_some());

    Ok(())
}

#[laravel::test]
async fn researchers_cannot_bulk_delete_languages(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Language::factory().create().await?;

    app.post("/languages/bulk-destroy")
        .acting_as(&researcher)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_status(403);

    assert!(Language::find(item.id).await?.is_some());

    Ok(())
}
