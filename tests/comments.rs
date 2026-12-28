use app::models::{Book, Comment, CommentStatus, ContentNode, User, UserRole};
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_comments(app: Application) {
    app.get("/comments").await.assert_redirect_to("/login");
    app.post("/comments")
        .form([("content", "Hidden")])
        .await
        .assert_redirect_to("/login");
}

#[laravel::test]
async fn the_index_lists_visible_comments_and_filters_by_content_and_status(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let book = Book::factory().create().await?;
    Comment::factory()
        .written_by(&user)
        .on_book(&book)
        .with_content("Alpha")
        .create()
        .await?;
    Comment::factory()
        .written_by(&user)
        .on_book(&book)
        .with_content("Beta")
        .with_status(CommentStatus::Flagged)
        .create()
        .await?;
    let mut deleted = Comment::factory()
        .written_by(&user)
        .on_book(&book)
        .with_content("Deleted")
        .create()
        .await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    app.get("/comments")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Comments/Index")
        .equals("comments.total", 2)
        .equals("comments.data.0.content", "Beta")
        .missing("comments.data.2");

    app.get("/comments?q=Alpha")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("comments.total", 1)
        .equals("comments.data.0.content", "Alpha");

    app.get("/comments?status=flagged")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("comments.total", 1)
        .equals("comments.data.0.content", "Beta");

    Ok(())
}

#[laravel::test]
async fn any_authenticated_user_can_open_the_create_form(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    Book::factory().create().await?;

    app.get("/comments/create")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Comments/Create")
        .equals("entities.0.entity_type", "book");

    Ok(())
}

#[laravel::test]
async fn the_create_form_offers_only_visible_comments_of_each_entity(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let book = Book::factory().create().await?;
    let parent = Comment::factory()
        .written_by(&user)
        .on_book(&book)
        .with_content("Original comment")
        .create()
        .await?;
    let mut deleted = Comment::factory()
        .written_by(&user)
        .on_book(&book)
        .with_content("Deleted comment")
        .create()
        .await?;
    update!(deleted {
        deleted_at: laravel::now()
    })
    .await?;

    app.get("/comments/create")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Comments/Create")
        .equals("comments.0.id", parent.id.to_string())
        .equals("comments.0.entity_type", "book")
        .equals("comments.0.entity_id", book.id.to_string())
        .equals("comments.0.label", format!("{}: Original comment", user.name))
        .has_count("comments", 1);

    Ok(())
}

#[laravel::test]
async fn a_user_can_comment_on_an_entity_as_themselves(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Researcher).create().await?;
    let other = User::factory().create().await?;
    let book = Book::factory().create().await?;
    let entity_id = book.id.to_string();
    let other_id = other.id.to_string();

    let response = app
        .post("/comments")
        .acting_as(&user)
        .form([
            ("content", "Nice"),
            ("entity_type", "book"),
            ("entity_id", entity_id.as_str()),
            ("user_id", other_id.as_str()),
        ])
        .await;

    let comment = Comment::first_where(Comment::content.eq("Nice"))
        .await?
        .expect("the comment was stored");

    response.assert_redirect_to(format!("/comments/{}", comment.id));
    assert_eq!(comment.user_id, user.id);
    assert_eq!(comment.entity_id, book.id);
    assert_eq!(comment.status, CommentStatus::Approved);

    Ok(())
}

#[laravel::test]
async fn a_comment_may_target_a_content_node(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let node = ContentNode::factory().create().await?;
    let node_id = node.id.to_string();

    app.post("/comments")
        .acting_as(&user)
        .form([
            ("content", "On a node"),
            ("entity_type", "content_node"),
            ("entity_id", node_id.as_str()),
        ])
        .await
        .assert_redirect();

    let comment = Comment::first_where(Comment::content.eq("On a node"))
        .await?
        .expect("the comment was stored");
    assert_eq!(comment.entity_id, node.id);

    Ok(())
}

#[laravel::test]
async fn a_reply_belongs_to_its_parent_comment(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let book = Book::factory().create().await?;
    let book_id = book.id.to_string();
    let parent = Comment::factory()
        .written_by(&user)
        .on_book(&book)
        .with_content("Parent")
        .create()
        .await?;
    let parent_id = parent.id.to_string();

    app.post("/comments")
        .acting_as(&user)
        .form([
            ("content", "Reply"),
            ("entity_type", "book"),
            ("entity_id", book_id.as_str()),
            ("parent_id", parent_id.as_str()),
        ])
        .await
        .assert_redirect();

    let reply = Comment::first_where(Comment::content.eq("Reply"))
        .await?
        .expect("the reply was stored");
    assert_eq!(reply.parent_id, Some(parent.id));

    Ok(())
}

#[laravel::test]
async fn a_reply_must_share_its_parent_entity(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let first = Book::factory().create().await?;
    let second = Book::factory().create().await?;
    let parent = Comment::factory().written_by(&user).on_book(&first).create().await?;
    let parent_id = parent.id.to_string();
    let second_id = second.id.to_string();

    app.post("/comments")
        .acting_as(&user)
        .form([
            ("content", "Reply"),
            ("entity_type", "book"),
            ("entity_id", second_id.as_str()),
            ("parent_id", parent_id.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["parent_id"]);

    Ok(())
}

#[laravel::test]
async fn creating_a_comment_validates_its_fields(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let missing = laravel::str::Uuid::from_u128(1);
    let missing_id = missing.to_string();

    app.post("/comments")
        .acting_as(&user)
        .form([
            ("content", ""),
            ("entity_type", "book"),
            ("entity_id", missing_id.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["content"]);

    app.post("/comments")
        .acting_as(&user)
        .form([
            ("content", "Hello"),
            ("entity_type", "book"),
            ("entity_id", missing_id.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["entity_id"]);

    app.post("/comments")
        .acting_as(&user)
        .form([
            ("content", "Hello"),
            ("entity_type", "unicorn"),
            ("entity_id", missing_id.as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["entity_type"]);

    Ok(())
}

#[laravel::test]
async fn the_show_page_displays_a_comment(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let user_name = user.name.clone();
    let book = Book::factory().titled("The Book").create().await?;
    let comment = Comment::factory()
        .written_by(&user)
        .on_book(&book)
        .with_content("Insightful")
        .create()
        .await?;

    app.get(format!("/comments/{}", comment.id))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Comments/Show")
        .equals("comment.content", "Insightful")
        .equals("comment.user.name", user_name.as_str())
        .equals("comment.entity.title", "The Book");

    Ok(())
}

#[laravel::test]
async fn only_the_owner_can_change_a_comment(app: Application) -> laravel::Result<()> {
    let owner = User::factory().create().await?;
    let other = User::factory().with_role(UserRole::Editor).create().await?;
    let comment = Comment::factory().written_by(&owner).create().await?;
    let uri = format!("/comments/{}", comment.id);

    app.get(format!("{uri}/edit"))
        .acting_as(&other)
        .await
        .assert_status(403);
    app.patch(&uri)
        .acting_as(&other)
        .form([("content", "Hacked")])
        .await
        .assert_status(403);
    app.delete(&uri).acting_as(&other).await.assert_status(403);

    app.get(format!("{uri}/edit"))
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Comments/Edit");
    app.patch(&uri)
        .acting_as(&owner)
        .form([("content", "Mine")])
        .await
        .assert_redirect_to(&uri);

    let updated = Comment::find_or_fail(comment.id).await?;
    assert_eq!(updated.content, "Mine");

    Ok(())
}

#[laravel::test]
async fn the_owner_can_soft_delete_a_comment(app: Application) -> laravel::Result<()> {
    let owner = User::factory().create().await?;
    let comment = Comment::factory().written_by(&owner).create().await?;

    app.delete(format!("/comments/{}", comment.id))
        .acting_as(&owner)
        .await
        .assert_redirect_to("/comments");

    let deleted = Comment::find_or_fail(comment.id).await?;
    assert!(deleted.deleted_at.is_some());

    app.get(format!("/comments/{}", comment.id))
        .acting_as(&owner)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn the_super_admin_can_moderate_any_comment(app: Application) -> laravel::Result<()> {
    let owner = User::factory().create().await?;
    let admin = User::factory().super_admin().create().await?;
    let comment = Comment::factory().written_by(&owner).create().await?;

    app.patch(format!("/comments/{}", comment.id))
        .acting_as(&admin)
        .form([("content", "Moderated")])
        .await
        .assert_redirect();

    let updated = Comment::find_or_fail(comment.id).await?;
    assert_eq!(updated.content, "Moderated");

    app.delete(format!("/comments/{}", comment.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/comments");

    assert!(Comment::find_or_fail(comment.id).await?.deleted_at.is_some());

    Ok(())
}

#[laravel::test]
async fn comments_on_restricted_entities_are_hidden_and_redacted_without_clearance(
    app: Application,
) -> laravel::Result<()> {
    let mut book = Book::factory().titled("Restricted target").create().await?;
    update!(book { is_restricted: true }).await?;
    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let comment = Comment::factory()
        .written_by(&verified)
        .on_book(&book)
        .with_content("Restricted comment")
        .create()
        .await?;

    app.get("/comments")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("comments.total", 0);
    app.get("/comments")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("comments.total", 1)
        .equals("comments.data.0.entity.title", "Restricted target")
        .missing("comments.data.0.entity.slug");

    app.get(format!("/comments/{}", comment.id))
        .acting_as(&researcher)
        .await
        .assert_status(404);
    app.get(format!("/comments/{}", comment.id))
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("comment.entity.title", "Restricted target")
        .missing("comment.entity.slug");

    app.get("/comments/create")
        .acting_as(&researcher)
        .await
        .assert_ok()
        .assert_inertia()
        .missing("entities.0")
        .missing("comments.0");
    app.get("/comments/create")
        .acting_as(&verified)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entities.0.id", book.id.to_string())
        .equals("comments.0.id", comment.id.to_string());

    app.post("/comments")
        .acting_as(&researcher)
        .form([
            ("content", "Blocked"),
            ("entity_type", "book"),
            ("entity_id", book.id.to_string().as_str()),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["entity_id"]);
    assert!(Comment::first_where(Comment::content.eq("Blocked")).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn internal_and_unapproved_comments_are_hidden_from_other_users(app: Application) -> laravel::Result<()> {
    let owner = User::factory().with_role(UserRole::Researcher).create().await?;
    let other = User::factory().with_role(UserRole::Researcher).create().await?;
    let admin = User::factory().super_admin().create().await?;
    let book = Book::factory().create().await?;
    let mut internal = Comment::factory()
        .written_by(&owner)
        .on_book(&book)
        .with_content("Internal note")
        .create()
        .await?;
    update!(internal { is_internal: true }).await?;
    let mut rejected = Comment::factory()
        .written_by(&owner)
        .on_book(&book)
        .with_content("Rejected note")
        .with_status(CommentStatus::Rejected)
        .create()
        .await?;
    update!(rejected {
        status: CommentStatus::Rejected
    })
    .await?;

    app.get("/comments")
        .acting_as(&other)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("comments.total", 0);
    app.get("/comments")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("comments.total", 1)
        .equals("comments.data.0.id", rejected.id.to_string());
    app.get("/comments")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("comments.total", 2);

    app.get(format!("/comments/{}", internal.id))
        .acting_as(&owner)
        .await
        .assert_status(404);
    app.get(format!("/comments/{}", internal.id))
        .acting_as(&admin)
        .await
        .assert_ok();
    app.get(format!("/comments/{}", rejected.id))
        .acting_as(&other)
        .await
        .assert_status(404);

    Ok(())
}
