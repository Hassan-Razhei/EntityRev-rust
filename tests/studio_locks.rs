use app::actions::studio::locks::cleanup_expired_locks;
use app::models::{Book, ContentNode, DocumentLock, StudioEntityType, StudioLock, User, UserRole};
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::time::{Dates, ToSpan};

async fn node() -> laravel::Result<(User, ContentNode)> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;

    Ok((user, node))
}

#[laravel::test]
async fn a_node_lock_is_acquired_renewed_and_released(app: Application) -> laravel::Result<()> {
    let (holder, node) = node().await?;
    let other = User::factory().with_role(UserRole::Editor).create().await?;

    let acquired = app
        .post("/api/studio/locks")
        .acting_as(&holder)
        .json(json!({ "node_id": node.id }))
        .await;
    let data = acquired.assert_ok().json();
    let token = data["lock_token"].as_str().expect("a token").to_owned();
    assert_eq!(data["heartbeat_interval"], 30);
    assert!(data["expires_at"].is_string());

    // Re-acquiring as the holder keeps the same token.
    let renewed = app
        .post("/api/studio/locks")
        .acting_as(&holder)
        .json(json!({ "node_id": node.id }))
        .await;
    renewed.assert_ok().assert_json_path("lock_token", token.as_str());

    // Another user is refused, and cannot renew or release it.
    app.post("/api/studio/locks")
        .acting_as(&other)
        .json(json!({ "node_id": node.id }))
        .await
        .assert_status(423)
        .assert_json_path("locked_by", holder.id.to_string());

    let heartbeat_url = format!("/api/studio/locks/{}/heartbeat", node.id);
    app.post(&heartbeat_url)
        .acting_as(&other)
        .json(json!({ "lock_token": token }))
        .await
        .assert_status(423);

    app.post(&heartbeat_url)
        .acting_as(&holder)
        .json(json!({ "lock_token": token }))
        .await
        .assert_ok();

    let release_url = format!("/api/studio/locks/{}", node.id);
    app.delete(&release_url)
        .acting_as(&other)
        .json(json!({ "lock_token": token }))
        .await
        .assert_status(423);

    app.delete(&release_url)
        .acting_as(&holder)
        .json(json!({ "lock_token": token }))
        .await
        .assert_no_content();

    // The row is gone, so anyone may take the lock now.
    app.post("/api/studio/locks")
        .acting_as(&other)
        .json(json!({ "node_id": node.id }))
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn an_expired_node_lock_is_taken_over(app: Application) -> laravel::Result<()> {
    let (holder, node) = node().await?;
    let other = User::factory().with_role(UserRole::Editor).create().await?;

    let first = app
        .post("/api/studio/locks")
        .acting_as(&holder)
        .json(json!({ "node_id": node.id }))
        .await;
    let first_token = first.json()["lock_token"].as_str().unwrap().to_owned();

    app.travel(46.seconds());

    let taken = app
        .post("/api/studio/locks")
        .acting_as(&other)
        .json(json!({ "node_id": node.id }))
        .await;
    let taken = taken.assert_ok().json();
    let taken_token = taken["lock_token"].as_str().expect("a token");

    assert_ne!(taken_token, first_token);

    Ok(())
}

#[laravel::test]
async fn a_document_lock_is_held_per_entity(app: Application) -> laravel::Result<()> {
    let holder = User::factory().with_role(UserRole::Editor).create().await?;
    let other = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let second_book = Book::factory().create().await?;

    let acquired = app
        .post("/api/document-locks")
        .acting_as(&holder)
        .json(json!({ "entity_type": "book", "entity_id": book.id }))
        .await;
    let data = acquired.assert_ok().json();
    let token = data["lock_token"].as_str().expect("a token").to_owned();
    assert_eq!(data["scope"], "document");
    assert_eq!(data["entity_type"], "book");

    app.post("/api/document-locks")
        .acting_as(&other)
        .json(json!({ "entity_type": "book", "entity_id": book.id }))
        .await
        .assert_status(423);

    // A different entity has its own lock.
    app.post("/api/document-locks")
        .acting_as(&other)
        .json(json!({ "entity_type": "book", "entity_id": second_book.id }))
        .await
        .assert_ok();

    let heartbeat_url = format!("/api/document-locks/book/{}/heartbeat", book.id);
    app.post(&heartbeat_url)
        .acting_as(&other)
        .json(json!({ "lock_token": token }))
        .await
        .assert_status(423);
    app.post(&heartbeat_url)
        .acting_as(&holder)
        .json(json!({ "lock_token": token }))
        .await
        .assert_ok();

    let release_url = format!("/api/document-locks/book/{}", book.id);
    app.delete(&release_url)
        .acting_as(&other)
        .json(json!({ "lock_token": token }))
        .await
        .assert_status(423);
    app.delete(&release_url)
        .acting_as(&holder)
        .json(json!({ "lock_token": token }))
        .await
        .assert_no_content();

    Ok(())
}

#[laravel::test]
async fn document_locks_validate_their_entity(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;

    app.post("/api/document-locks")
        .acting_as(&user)
        .json(json!({ "entity_type": "poem", "entity_id": book.id }))
        .await
        .assert_status(422);

    app.post("/api/document-locks")
        .acting_as(&user)
        .json(json!({ "entity_type": "book", "entity_id": laravel::str::uuid() }))
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn locks_are_closed_to_non_studio_roles(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let node = ContentNode::factory().create().await?;

    app.post("/api/studio/locks")
        .acting_as(&researcher)
        .json(json!({ "node_id": node.id }))
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn a_document_heartbeat_requires_a_real_entity(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    app.post(format!("/api/document-locks/book/{}/heartbeat", laravel::str::uuid()))
        .acting_as(&user)
        .json(json!({ "lock_token": "whatever" }))
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn expired_locks_are_cleaned_up(_app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;

    create!(StudioLock {
        node_id: node.id,
        user_id: user.id,
        lock_token: laravel::str::random(64),
        expires_at: laravel::now().minus(1.minutes()),
    })
    .await?;
    create!(DocumentLock {
        entity_type: StudioEntityType::Book,
        entity_id: book.id,
        user_id: user.id,
        lock_token: laravel::str::random(64),
        expires_at: laravel::now().minus(1.minutes()),
    })
    .await?;

    let (node_locks, document_locks) = cleanup_expired_locks().await?;

    assert!(node_locks >= 1);
    assert_eq!(document_locks, 1);
    assert!(
        StudioLock::query()
            .filter(StudioLock::node_id.eq(node.id))
            .first()
            .await?
            .is_none()
    );
    assert!(
        DocumentLock::query()
            .filter(DocumentLock::entity_id.eq(book.id))
            .first()
            .await?
            .is_none()
    );

    Ok(())
}
