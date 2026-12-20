use app::models::{Book, Topic, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_topics(app: Application) {
    app.get("/topics").await.assert_redirect_to("/login");
    app.post("/topics")
        .form([("name", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_topics_with_their_parent(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let parent = Topic::factory().named("Parent").create().await?;
    Topic::factory().named("Child").child_of(&parent).create().await?;
    let mut deleted = Topic::factory().named("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/topics").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Topics/Index")
        .equals("topics.total", 2)
        .equals("topics.data.0.name", "Child")
        .equals("topics.data.0.parent.name", "Parent")
        .equals("topics.data.1.name", "Parent")
        .missing("topics.data.2");

    let filtered = app.get("/topics?q=Parent").acting_as(&user).await;
    filtered
        .assert_ok()
        .assert_inertia()
        .equals("topics.total", 1)
        .equals("topics.data.0.name", "Parent");

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_topic_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/topics/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/topics/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Topics/Create");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_topic(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let parent = Topic::factory().named("Parent").create().await?;
    let parent_id = parent.id.to_string();

    let response = app
        .post("/topics")
        .acting_as(&user)
        .form([
            ("name", "Science"),
            ("parent_id", parent_id.as_str()),
            ("description", "All things science"),
        ])
        .await;

    let topic = Topic::first_where(Topic::name.eq("Science"))
        .await?
        .expect("the topic was stored");

    response.assert_redirect_to(format!("/topics/{}", topic.id));
    assert_eq!(topic.slug, "science");
    assert_eq!(topic.parent_id, Some(parent.id));
    assert_eq!(topic.description.as_deref(), Some("All things science"));

    Ok(())
}

#[laravel::test]
async fn a_repeated_name_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/topics")
            .acting_as(&user)
            .form([("name", "Science")])
            .await
            .assert_redirect();
    }

    let slugs = Topic::query()
        .filter(Topic::name.eq("Science"))
        .order_by(Topic::slug)
        .pluck(Topic::slug)
        .await?;

    assert_eq!(slugs, ["science", "science-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_topic_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/topics")
        .acting_as(&user)
        .form([("name", ""), ("parent_id", "00000000-0000-0000-0000-000000000000")])
        .await
        .assert_redirect()
        .assert_invalid(&["name", "parent_id"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_lists_a_topic_and_its_children(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let parent = Topic::factory().named("Parent").create().await?;
    Topic::factory().named("Child").child_of(&parent).create().await?;
    let book = Book::factory().titled("Visible Book").create().await?;
    let mut deleted = Book::factory().titled("Deleted Book").create().await?;
    parent.books().attach(&book).await?;
    parent.books().attach(&deleted).await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    app.get(format!("/topics/{}", parent.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Topics/Show")
        .equals("topic.name", "Parent")
        .equals("topic.books_count", 1)
        .equals("topic.books.0.title", "Visible Book")
        .has_count("topic.books", 1)
        .equals("children.0.name", "Child");

    Ok(())
}

#[laravel::test]
async fn the_edit_form_excludes_the_topic_itself(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let topic = Topic::factory().named("Mine").create().await?;
    Topic::factory().named("Other").create().await?;

    app.get(format!("/topics/{}/edit", topic.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Topics/Edit")
        .equals("parents.0.name", "Other")
        .missing("parents.1");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_topic(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let topic = Topic::factory().named("Old").create().await?;
    let original_slug = topic.slug.clone();

    app.patch(format!("/topics/{}", topic.id))
        .acting_as(&user)
        .form([("name", "New")])
        .await
        .assert_redirect_to(format!("/topics/{}", topic.id));

    let updated = Topic::find_or_fail(topic.id).await?;
    assert_eq!(updated.name, "New");
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_topic_cannot_be_its_own_parent(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let topic = Topic::factory().create().await?;
    let id = topic.id.to_string();

    app.patch(format!("/topics/{}", topic.id))
        .acting_as(&user)
        .form([("parent_id", id.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["parent_id"]);

    Ok(())
}

#[laravel::test]
async fn a_topic_cannot_move_under_its_own_child(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let parent = Topic::factory().create().await?;
    let child = Topic::factory().child_of(&parent).create().await?;
    let child_id = child.id.to_string();

    app.patch(format!("/topics/{}", parent.id))
        .acting_as(&user)
        .form([("parent_id", child_id.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["parent_id"]);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_topic(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let topic = Topic::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/topics/{}", topic.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/topics/{}", topic.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/topics");

    let deleted = Topic::find_or_fail(topic.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/topics/{}", topic.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_topics(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let topic = Topic::factory().create().await?;
    let uri = format!("/topics/{}", topic.id);

    app.post("/topics")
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
async fn chief_editors_can_bulk_delete_topics(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let first = Topic::factory().create().await?;
    let second = Topic::factory().create().await?;
    let kept = Topic::factory().create().await?;

    app.post("/topics/bulk-destroy")
        .acting_as(&chief)
        .form(vec![("ids[]", first.id.to_string()), ("ids[]", second.id.to_string())])
        .await
        .assert_redirect_to("/topics");

    assert!(Topic::find_or_fail(first.id).await?.deleted_at.is_some());
    assert!(Topic::find_or_fail(second.id).await?.deleted_at.is_some());
    assert!(Topic::find_or_fail(kept.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn researchers_cannot_bulk_delete_topics(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Topic::factory().create().await?;

    app.post("/topics/bulk-destroy")
        .acting_as(&researcher)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_status(403);

    assert!(Topic::find_or_fail(item.id).await?.deleted_at.is_none());

    Ok(())
}
