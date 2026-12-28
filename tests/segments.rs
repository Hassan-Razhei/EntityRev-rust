use app::models::{Audio, ContentNode, User, UserRole, Video};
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

#[laravel::test]
async fn guests_cannot_touch_segments(app: Application) -> laravel::Result<()> {
    let audio = Audio::factory().create().await?;
    let id = laravel::str::Uuid::from_u128(1);

    app.post("/api/segments")
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "ضيف",
        }))
        .await
        .assert_status(401);
    app.put(format!("/api/segments/{id}"))
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "ضيف",
        }))
        .await
        .assert_status(401);
    app.delete(format!("/api/segments/{id}"))
        .json(json!({ "entity_id": audio.id, "entity_type": "audio" }))
        .await
        .assert_status(401);

    Ok(())
}

#[laravel::test]
async fn segments_validate_inputs_and_entity_existence(app: Application) -> laravel::Result<()> {
    let (user, audio) = editor_and_audio().await?;
    let ghost = laravel::str::Uuid::from_u128(1);
    let long_title = "ع".repeat(256);

    let invalid_payloads = [
        json!({ "entity_id": audio.id, "entity_type": "audio", "start_time": 5 }),
        json!({ "entity_id": audio.id, "entity_type": "audio", "title": "", "start_time": 5 }),
        json!({ "entity_id": audio.id, "entity_type": "audio", "title": long_title, "start_time": 5 }),
        json!({ "entity_id": audio.id, "entity_type": "audio", "title": "سالب", "start_time": -1 }),
        json!({ "entity_id": audio.id, "entity_type": "audio", "title": "سالب", "start_time": 1, "end_time": -1 }),
        json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "مقلوب",
            "start_time": 20,
            "end_time": 10,
        }),
        json!({ "entity_id": "not-a-uuid", "entity_type": "audio", "title": "معطوب" }),
        json!({ "entity_id": audio.id, "entity_type": "poem", "title": "نوع مجهول" }),
    ];

    for payload in invalid_payloads {
        app.post("/api/segments")
            .acting_as(&user)
            .json(payload)
            .await
            .assert_status(422);
    }

    app.post("/api/segments")
        .acting_as(&user)
        .json(json!({ "entity_id": ghost, "entity_type": "audio", "title": "مفقود" }))
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn audio_and_video_segments_use_their_default_node_kinds_and_end_times(app: Application) -> laravel::Result<()> {
    let (user, audio) = editor_and_audio().await?;
    let mut video = Video::factory().create().await?;
    laravel::model::update!(video { duration_ms: 60_000 }).await?;

    let created = app
        .post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "صوتي",
            "start_time": 5,
        }))
        .await
        .assert_created()
        .json();
    let audio_segment = ContentNode::find(
        created["segment"]["id"]
            .as_str()
            .expect("the segment id")
            .parse::<laravel::str::Uuid>()
            .expect("a uuid"),
    )
    .await?
    .expect("the segment exists");
    assert_eq!(audio_segment.node_type, app::models::ContentNodeKind::Segment);
    assert_eq!(audio_segment.start_ms, Some(5_000));
    assert_eq!(audio_segment.end_ms, Some(15_000));

    let created = app
        .post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": video.id,
            "entity_type": "video",
            "title": "مرئي",
            "start_time": 20,
            "end_time": 35,
        }))
        .await
        .assert_created()
        .json();
    let video_segment = ContentNode::find(
        created["segment"]["id"]
            .as_str()
            .expect("the segment id")
            .parse::<laravel::str::Uuid>()
            .expect("a uuid"),
    )
    .await?
    .expect("the segment exists");
    assert_eq!(video_segment.node_type, app::models::ContentNodeKind::Scene);
    assert_eq!(video_segment.start_ms, Some(20_000));
    assert_eq!(video_segment.end_ms, Some(35_000));

    Ok(())
}

#[laravel::test]
async fn segments_are_scoped_to_their_entity_for_updates_and_deletes(app: Application) -> laravel::Result<()> {
    let (user, audio) = editor_and_audio().await?;
    let other = Audio::factory().create().await?;
    let ghost = laravel::str::Uuid::from_u128(1);

    let created = app
        .post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "مقطع",
            "start_time": 10,
        }))
        .await
        .assert_created()
        .json();
    let id = created["segment"]["id"].as_str().expect("the segment id").to_owned();

    // Another entity cannot delete or update the segment.
    app.delete(format!("/api/segments/{id}"))
        .acting_as(&user)
        .json(json!({ "entity_id": other.id, "entity_type": "audio" }))
        .await
        .assert_not_found();
    app.put(format!("/api/segments/{id}"))
        .acting_as(&user)
        .json(json!({ "entity_id": other.id, "entity_type": "audio", "title": "خاطئ" }))
        .await
        .assert_not_found();

    let untouched = ContentNode::find(id.parse::<laravel::str::Uuid>().expect("a uuid"))
        .await?
        .expect("the segment still exists");
    assert!(untouched.deleted_at.is_none());
    assert_eq!(untouched.title, "مقطع");

    // Malformed and unknown ids are not found.
    app.put("/api/segments/not-a-uuid")
        .acting_as(&user)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio", "title": "x" }))
        .await
        .assert_not_found();
    app.delete("/api/segments/not-a-uuid")
        .acting_as(&user)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio" }))
        .await
        .assert_not_found();
    app.put(format!("/api/segments/{ghost}"))
        .acting_as(&user)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio", "title": "x" }))
        .await
        .assert_not_found();
    app.delete(format!("/api/segments/{ghost}"))
        .acting_as(&user)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio" }))
        .await
        .assert_not_found();

    // A deleted segment cannot be updated or deleted again.
    app.delete(format!("/api/segments/{id}"))
        .acting_as(&user)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio" }))
        .await
        .assert_ok();
    app.delete(format!("/api/segments/{id}"))
        .acting_as(&user)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio" }))
        .await
        .assert_not_found();
    app.put(format!("/api/segments/{id}"))
        .acting_as(&user)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio", "title": "بعد الحذف" }))
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn an_invalid_segment_update_rolls_back_the_title_change(app: Application) -> laravel::Result<()> {
    let (user, audio) = editor_and_audio().await?;

    let created = app
        .post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "الأصلي",
            "start_time": 10,
            "end_time": 20,
        }))
        .await
        .assert_created()
        .json();
    let id = created["segment"]["id"].as_str().expect("the segment id").to_owned();

    app.put(format!("/api/segments/{id}"))
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "عنوان يجب التراجع عنه",
            "end_time": 5,
        }))
        .await
        .assert_status(422);

    let unchanged = ContentNode::find(id.parse::<laravel::str::Uuid>().expect("a uuid"))
        .await?
        .expect("the segment exists");
    assert_eq!(unchanged.title, "الأصلي");
    assert_eq!(unchanged.end_ms, Some(20_000));

    Ok(())
}

#[laravel::test]
async fn another_users_segment_or_document_lock_blocks_segment_mutations(app: Application) -> laravel::Result<()> {
    let owner = User::factory().with_role(UserRole::Editor).create().await?;
    let other = User::factory().with_role(UserRole::Editor).create().await?;
    let audio = Audio::factory().create().await?;

    let created = app
        .post("/api/segments")
        .acting_as(&owner)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "مقطع",
            "start_time": 10,
        }))
        .await
        .assert_created()
        .json();
    let id = created["segment"]["id"].as_str().expect("the segment id").to_owned();

    let lock = app
        .post("/api/studio/locks")
        .acting_as(&other)
        .json(json!({ "node_id": id }))
        .await
        .assert_ok()
        .json();
    let lock_token = lock["lock_token"].as_str().expect("lock token");

    app.put(format!("/api/segments/{id}"))
        .acting_as(&owner)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio", "title": "ممنوع" }))
        .await
        .assert_status(423)
        .assert_json_path("locked_by", other.id.to_string());
    app.delete(format!("/api/segments/{id}"))
        .acting_as(&owner)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio" }))
        .await
        .assert_status(423);

    app.delete(format!("/api/studio/locks/{id}"))
        .acting_as(&other)
        .json(json!({ "lock_token": lock_token }))
        .await
        .assert_no_content();

    let document = app
        .post("/api/document-locks")
        .acting_as(&other)
        .json(json!({ "entity_type": "audio", "entity_id": audio.id }))
        .await
        .assert_ok()
        .json();
    let document_token = document["lock_token"].as_str().expect("document token");

    app.put(format!("/api/segments/{id}"))
        .acting_as(&owner)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio", "title": "ممنوع" }))
        .await
        .assert_status(423)
        .assert_json_path("locked_by", other.id.to_string());

    app.delete(format!("/api/document-locks/audio/{}", audio.id))
        .acting_as(&other)
        .json(json!({ "lock_token": document_token }))
        .await
        .assert_no_content();

    app.put(format!("/api/segments/{id}"))
        .acting_as(&owner)
        .json(json!({ "entity_id": audio.id, "entity_type": "audio", "title": "مسموح" }))
        .await
        .assert_ok();

    Ok(())
}
