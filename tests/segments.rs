use app::models::{Audio, ContentNode, User, UserRole};
use laravel::testing::prelude::*;

async fn editor_and_audio() -> laravel::Result<(User, Audio)> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let mut audio = Audio::factory().create().await?;
    laravel::model::update!(audio { duration_ms: 60_000 }).await?;

    Ok((user, audio))
}

fn ordered_segments(nodes: Vec<ContentNode>) -> Vec<(i32, String)> {
    nodes.into_iter().map(|node| (node.order, node.title)).collect()
}

#[laravel::test]
async fn segments_are_created_reordered_updated_and_deleted(app: Application) -> laravel::Result<()> {
    let (user, audio) = editor_and_audio().await?;

    app.post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "المقطع الثاني",
            "start_time": 30,
        }))
        .await
        .assert_created();

    app.post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "المقطع الأول",
            "start_time": 10,
            "end_time": 20,
        }))
        .await
        .assert_created();

    let nodes = ContentNode::query()
        .filter(ContentNode::entity_id.eq(audio.id))
        .order_by(ContentNode::order)
        .get()
        .await?;
    assert_eq!(
        ordered_segments(nodes),
        vec![(1, "المقطع الأول".to_owned()), (2, "المقطع الثاني".to_owned())]
    );

    let first = ContentNode::query()
        .filter(ContentNode::entity_id.eq(audio.id) & ContentNode::title.eq("المقطع الأول"))
        .first()
        .await?
        .expect("the segment exists");
    assert_eq!(first.start_ms, Some(10_000));
    assert_eq!(first.end_ms, Some(20_000));

    // Moving the start back to zero keeps it first and renames it.
    app.put(format!("/api/segments/{}", first.id))
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "مقطع معدّل",
            "start_time": 0,
        }))
        .await
        .assert_ok();

    let updated = ContentNode::find(first.id).await?.expect("the segment exists");
    assert_eq!(updated.title, "مقطع معدّل");
    assert_eq!(updated.start_ms, Some(0));

    app.delete(format!("/api/segments/{}", first.id))
        .acting_as(&user)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio" }))
        .await
        .assert_ok();

    let deleted = ContentNode::find(first.id).await?.expect("the row is soft-deleted");
    assert!(deleted.deleted_at.is_some());

    let remaining = ContentNode::query()
        .filter(ContentNode::is_visible() & ContentNode::entity_id.eq(audio.id))
        .order_by(ContentNode::order)
        .get()
        .await?;
    assert_eq!(ordered_segments(remaining), vec![(1, "المقطع الثاني".to_owned())]);

    Ok(())
}

#[laravel::test]
async fn segments_must_belong_to_a_media_entity(app: Application) -> laravel::Result<()> {
    let (user, audio) = editor_and_audio().await?;
    let other = Audio::factory().create().await?;
    let book = app::models::Book::factory().create().await?;

    let segment = app
        .post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "مقطع",
            "start_time": 1,
        }))
        .await;
    let segment_id = segment.json()["segment"]["id"].as_str().unwrap().to_owned();

    // A segment of another entity is invisible under this one.
    app.put(format!("/api/segments/{segment_id}"))
        .acting_as(&user)
        .json(json!({ "entity_id": other.id, "entity_type": "audio", "title": "خاطئ" }))
        .await
        .assert_not_found();

    // Books have no segments.
    app.post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": book.id,
            "entity_type": "book",
            "title": "مقطع كتاب",
        }))
        .await
        .assert_status(422);

    Ok(())
}

#[laravel::test]
async fn only_studio_roles_may_touch_segments(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let audio = Audio::factory().create().await?;

    app.post("/api/segments")
        .acting_as(&researcher)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "ممنوع",
        }))
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn a_segments_end_time_is_updated_and_must_follow_its_start(app: Application) -> laravel::Result<()> {
    let (user, audio) = editor_and_audio().await?;

    let created = app
        .post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "مقطع",
            "start_time": 10,
            "end_time": 20,
        }))
        .await;
    let id = created.json()["segment"]["id"]
        .as_str()
        .expect("the segment id")
        .to_owned();

    app.put(format!("/api/segments/{id}"))
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "end_time": 30,
        }))
        .await
        .assert_ok();

    let updated = ContentNode::find(id.parse::<laravel::str::Uuid>().expect("a uuid"))
        .await?
        .expect("the segment exists");
    assert_eq!(updated.end_ms, Some(30_000));

    // The end may not precede the start, and both stay inside the recording.
    for payload in [
        json!({ "entity_id": audio.id, "entity_type": "audio", "end_time": 5 }),
        json!({ "entity_id": audio.id, "entity_type": "audio", "start_time": 40 }),
        json!({ "entity_id": audio.id, "entity_type": "audio", "end_time": 70 }),
    ] {
        app.put(format!("/api/segments/{id}"))
            .acting_as(&user)
            .json(payload)
            .await
            .assert_status(422);
    }

    Ok(())
}
