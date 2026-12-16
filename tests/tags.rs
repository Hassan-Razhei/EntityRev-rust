use app::models::{Tag, User, UserRole};
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_tags(app: Application) {
    app.get("/tags").await.assert_redirect_to("/login");
    app.post("/tags")
        .form([("name", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_tags_and_filters_by_name_and_type(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Tag::factory().named("Alpha").of_type("topic").create().await?;
    Tag::factory().named("Beta").of_type("general").create().await?;

    let page = app.get("/tags").acting_as(&user).await.assert_ok().assert_inertia();
    page.component("Tags/Index")
        .equals("tags.total", 2)
        .equals("tags.data.0.name", "Alpha")
        .equals("tags.data.0.tag_type", "topic")
        .equals("tags.data.1.name", "Beta")
        .missing("tags.data.2");

    app.get("/tags?q=Alpha")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("tags.total", 1);

    app.get("/tags?tag_type=general")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("tags.total", 1)
        .equals("tags.data.0.name", "Beta");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/tags/create").acting_as(&researcher).await.assert_status(403);

    app.get("/tags/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Tags/Create");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_tag(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    let response = app
        .post("/tags")
        .acting_as(&user)
        .form([("name", "Science"), ("tag_type", "topic")])
        .await;

    let tag = Tag::first_where(Tag::name.eq("Science"))
        .await?
        .expect("the tag was stored");

    response.assert_redirect_to(format!("/tags/{}", tag.id));
    assert_eq!(tag.slug, "science");
    assert_eq!(tag.tag_type, "topic");

    Ok(())
}

#[laravel::test]
async fn a_tag_defaults_to_the_general_type(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    app.post("/tags")
        .acting_as(&user)
        .form([("name", "General")])
        .await
        .assert_redirect();

    let tag = Tag::first_where(Tag::name.eq("General"))
        .await?
        .expect("the tag was stored");
    assert_eq!(tag.tag_type, "general");

    Ok(())
}

#[laravel::test]
async fn a_repeated_name_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/tags")
            .acting_as(&user)
            .form([("name", "Science")])
            .await
            .assert_redirect();
    }

    let slugs = Tag::query()
        .filter(Tag::name.eq("Science"))
        .order_by(Tag::slug)
        .pluck(Tag::slug)
        .await?;

    assert_eq!(slugs, ["science", "science-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_tag_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let long_type = "x".repeat(101);

    app.post("/tags")
        .acting_as(&user)
        .form([("name", ""), ("tag_type", long_type.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["name", "tag_type"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_tag(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let tag = Tag::factory().named("Science").of_type("topic").create().await?;

    app.get(format!("/tags/{}", tag.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Tags/Show")
        .equals("tag.name", "Science")
        .equals("tag.tag_type", "topic");

    Ok(())
}

#[laravel::test]
async fn the_edit_form_is_filled_with_the_tag(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let tag = Tag::factory().named("Science").create().await?;

    app.get(format!("/tags/{}/edit", tag.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Tags/Edit")
        .equals("tag.name", "Science");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_tag(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let tag = Tag::factory().named("Old").create().await?;
    let original_slug = tag.slug.clone();

    app.patch(format!("/tags/{}", tag.id))
        .acting_as(&user)
        .form([("name", "New"), ("tag_type", "topic")])
        .await
        .assert_redirect_to(format!("/tags/{}", tag.id));

    let updated = Tag::find_or_fail(tag.id).await?;
    assert_eq!(updated.name, "New");
    assert_eq!(updated.tag_type, "topic");
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_delete_a_tag(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let tag = Tag::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/tags/{}", tag.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/tags/{}", tag.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/tags");

    assert!(Tag::find(tag.id).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_tags(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let tag = Tag::factory().create().await?;
    let uri = format!("/tags/{}", tag.id);

    app.post("/tags")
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
async fn chief_editors_can_bulk_delete_tags(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let first = Tag::factory().create().await?;
    let second = Tag::factory().create().await?;
    let kept = Tag::factory().create().await?;

    app.post("/tags/bulk-destroy")
        .acting_as(&chief)
        .form(vec![("ids[]", first.id.to_string()), ("ids[]", second.id.to_string())])
        .await
        .assert_redirect_to("/tags");

    assert!(Tag::find(first.id).await?.is_none());
    assert!(Tag::find(second.id).await?.is_none());
    assert!(Tag::find(kept.id).await?.is_some());

    Ok(())
}

#[laravel::test]
async fn researchers_cannot_bulk_delete_tags(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Tag::factory().create().await?;

    app.post("/tags/bulk-destroy")
        .acting_as(&researcher)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_status(403);

    assert!(Tag::find(item.id).await?.is_some());

    Ok(())
}
