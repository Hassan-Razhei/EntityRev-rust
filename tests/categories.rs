use app::models::{Audio, Book, Category, Manuscript, User, UserRole, Video};
use laravel::model::update;
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_categories(app: Application) {
    app.get("/categories").await.assert_redirect_to("/login");
    app.post("/categories")
        .form([("name", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_categories_with_their_parent(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let parent = Category::factory().named("Parent").create().await?;
    Category::factory().named("Child").child_of(&parent).create().await?;
    let mut deleted = Category::factory().named("Deleted").create().await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    let response = app.get("/categories").acting_as(&user).await;
    let page = response.assert_ok().assert_inertia();
    page.component("Categories/Index")
        .equals("categories.total", 2)
        .equals("categories.data.0.name", "Child")
        .equals("categories.data.0.parent.name", "Parent")
        .equals("categories.data.1.name", "Parent")
        .missing("categories.data.2");

    let filtered = app.get("/categories?q=Parent").acting_as(&user).await;
    filtered
        .assert_ok()
        .assert_inertia()
        .equals("categories.total", 1)
        .equals("categories.data.0.name", "Parent");

    Ok(())
}

#[laravel::test]
async fn an_overlong_category_search_is_reported_instead_of_being_dropped(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Category::factory().named("Rust").create().await?;
    let overlong = "a".repeat(101);

    app.get(format!("/categories?q={overlong}"))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Categories/Index")
        .equals("filters.q", overlong.as_str())
        .equals("validation_error", "كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.")
        .equals("categories.total", 0)
        .missing("categories.data.0");

    let limit = "a".repeat(100);
    app.get(format!("/categories?q={limit}"))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Categories/Index")
        .equals("filters.q", limit.as_str())
        .equals("validation_error", json!(null));

    Ok(())
}

#[laravel::test]
async fn only_curators_can_open_the_create_form(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let cataloger = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.get("/categories/create")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/categories/create")
        .acting_as(&cataloger)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Categories/Create");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_create_a_category(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let parent = Category::factory().named("Parent").create().await?;
    let parent_id = parent.id.to_string();

    let response = app
        .post("/categories")
        .acting_as(&user)
        .form([
            ("name", "Science"),
            ("parent_id", parent_id.as_str()),
            ("description", "All things science"),
        ])
        .await;

    let category = Category::first_where(Category::name.eq("Science"))
        .await?
        .expect("the category was stored");

    response.assert_redirect_to(format!("/categories/{}", category.id));
    assert_eq!(category.slug, "science");
    assert_eq!(category.parent_id, Some(parent.id));
    assert_eq!(category.depth, 1);
    assert_eq!(category.description.as_deref(), Some("All things science"));

    Ok(())
}

#[laravel::test]
async fn a_repeated_name_gets_a_unique_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    for _ in 0..2 {
        app.post("/categories")
            .acting_as(&user)
            .form([("name", "Science")])
            .await
            .assert_redirect();
    }

    let slugs = Category::query()
        .filter(Category::name.eq("Science"))
        .order_by(Category::slug)
        .pluck(Category::slug)
        .await?;

    assert_eq!(slugs, ["science", "science-1"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_category_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;

    app.post("/categories")
        .acting_as(&user)
        .form([("name", ""), ("parent_id", "00000000-0000-0000-0000-000000000000")])
        .await
        .assert_redirect()
        .assert_invalid(&["name", "parent_id"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_lists_a_category_and_its_children(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let parent = Category::factory().named("Parent").create().await?;
    Category::factory().named("Child").child_of(&parent).create().await?;

    app.get(format!("/categories/{}", parent.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Categories/Show")
        .equals("category.name", "Parent")
        .equals("children.0.name", "Child");

    Ok(())
}

#[laravel::test]
async fn the_show_page_lists_visible_linked_content_and_its_counts(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let category = Category::factory().named("History").create().await?;
    let book = Book::factory().titled("Visible Book").create().await?;
    let manuscript = Manuscript::factory().titled("Visible Manuscript").create().await?;
    let audio = Audio::factory().titled("Visible Audio").create().await?;
    let video = Video::factory().titled("Visible Video").create().await?;
    let mut deleted = Book::factory().titled("Deleted Book").create().await?;
    book.categories().attach(&category).await?;
    manuscript.categories().attach(&category).await?;
    audio.categories().attach(&category).await?;
    video.categories().attach(&category).await?;
    deleted.categories().attach(&category).await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    app.get(format!("/categories/{}", category.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Categories/Show")
        .equals("category.books_count", 1)
        .equals("category.manuscripts_count", 1)
        .equals("category.audios_count", 1)
        .equals("category.videos_count", 1)
        .equals("category.books.0.title", "Visible Book")
        .equals("category.manuscripts.0.title", "Visible Manuscript")
        .equals("category.audios.0.title", "Visible Audio")
        .equals("category.videos.0.title", "Visible Video")
        .has_count("category.books", 1)
        .has_count("category.manuscripts", 1)
        .has_count("category.audios", 1)
        .has_count("category.videos", 1);

    Ok(())
}

#[laravel::test]
async fn the_edit_form_excludes_the_category_itself(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Cataloger).create().await?;
    let category = Category::factory().named("Mine").create().await?;
    Category::factory().named("Other").create().await?;

    app.get(format!("/categories/{}/edit", category.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Categories/Edit")
        .equals("parents.0.name", "Other")
        .missing("parents.1");

    Ok(())
}

#[laravel::test]
async fn a_curator_can_update_a_category(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let category = Category::factory().named("Old").create().await?;
    let original_slug = category.slug.clone();

    app.patch(format!("/categories/{}", category.id))
        .acting_as(&user)
        .form([("name", "New")])
        .await
        .assert_redirect_to(format!("/categories/{}", category.id));

    let updated = Category::find_or_fail(category.id).await?;
    assert_eq!(updated.name, "New");
    assert_eq!(updated.slug, original_slug);

    Ok(())
}

#[laravel::test]
async fn a_category_cannot_be_its_own_parent(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let category = Category::factory().create().await?;
    let id = category.id.to_string();

    app.patch(format!("/categories/{}", category.id))
        .acting_as(&user)
        .form([("parent_id", id.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["parent_id"]);

    Ok(())
}

#[laravel::test]
async fn a_category_cannot_move_under_its_own_child(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let parent = Category::factory().create().await?;
    let child = Category::factory().child_of(&parent).create().await?;
    let child_id = child.id.to_string();

    app.patch(format!("/categories/{}", parent.id))
        .acting_as(&user)
        .form([("parent_id", child_id.as_str())])
        .await
        .assert_redirect()
        .assert_invalid(&["parent_id"]);

    Ok(())
}

#[laravel::test]
async fn a_curator_can_soft_delete_a_category(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let category = Category::factory().create().await?;

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.delete(format!("/categories/{}", category.id))
        .acting_as(&editor)
        .await
        .assert_status(403);

    app.delete(format!("/categories/{}", category.id))
        .acting_as(&user)
        .await
        .assert_redirect_to("/categories");

    let deleted = Category::find_or_fail(category.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/categories/{}", category.id))
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_researcher_cannot_change_categories(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let category = Category::factory().create().await?;
    let uri = format!("/categories/{}", category.id);

    app.post("/categories")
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
async fn chief_editors_can_bulk_delete_categories(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let first = Category::factory().create().await?;
    let second = Category::factory().create().await?;
    let kept = Category::factory().create().await?;

    app.post("/categories/bulk-destroy")
        .acting_as(&chief)
        .form(vec![("ids[]", first.id.to_string()), ("ids[]", second.id.to_string())])
        .await
        .assert_redirect_to("/categories");

    assert!(Category::find_or_fail(first.id).await?.deleted_at.is_some());
    assert!(Category::find_or_fail(second.id).await?.deleted_at.is_some());
    assert!(Category::find_or_fail(kept.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn researchers_cannot_bulk_delete_categories(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let item = Category::factory().create().await?;

    app.post("/categories/bulk-destroy")
        .acting_as(&researcher)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_status(403);

    assert!(Category::find_or_fail(item.id).await?.deleted_at.is_none());

    Ok(())
}

#[laravel::test]
async fn category_bulk_deletion_returns_to_the_cockpit(app: Application) -> laravel::Result<()> {
    let chief = User::factory().with_role(UserRole::ChiefEditor).create().await?;
    let item = Category::factory().create().await?;
    let cockpit = "/superadmin/dashboard#categories";

    app.post("/categories/bulk-destroy")
        .acting_as(&chief)
        .header("x-cockpit-return-to", cockpit)
        .form(vec![("ids[]", item.id.to_string())])
        .await
        .assert_redirect_to(cockpit);

    assert!(Category::find_or_fail(item.id).await?.deleted_at.is_some());

    Ok(())
}
