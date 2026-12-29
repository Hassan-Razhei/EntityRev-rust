use app::models::{Audio, Book, ContentNode, Manuscript, ReadingPosition, StudioEntityType, User, UserRole, Video};
use laravel::model::{create, update};
use laravel::testing::prelude::*;

#[laravel::test]
async fn a_guest_can_read_a_public_book(app: Application) -> laravel::Result<()> {
    let book = Book::factory().titled("Al-Shifa").create().await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الباب الأول")
        .ordered(1)
        .create()
        .await?;
    let second = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الباب الثاني")
        .ordered(2)
        .create()
        .await?;

    app.get(format!("/reader/book/{}", book.slug))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Reader/Show")
        .equals("type", "book")
        .equals("entity.title", "Al-Shifa")
        .equals("is_full_view", true)
        .equals("hierarchy.0.title", "الباب الأول")
        .equals("hierarchy.1.title", "الباب الثاني")
        .equals("reading_position", serde_json::Value::Null)
        .has("html_content");

    app.get(format!("/reader/book/{}/{}", book.slug, second.id))
        .await
        .assert_ok()
        .assert_inertia()
        .equals("is_full_view", false)
        .equals("active_child_id", second.id.to_string())
        .equals("active_slug", second.slug.clone());

    Ok(())
}

#[laravel::test]
async fn the_reader_rejects_unknown_entities_and_nodes(app: Application) -> laravel::Result<()> {
    let book = Book::factory().create().await?;

    app.get("/reader/book/does-not-exist").await.assert_status(404);
    app.get("/reader/scroll/whatever").await.assert_status(404);
    app.get(format!("/reader/book/{}/does-not-exist", book.slug))
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn restricted_entities_need_a_privileged_reader(app: Application) -> laravel::Result<()> {
    let mut book = Book::factory().create().await?;
    update!(book { is_restricted: true }).await?;
    let url = format!("/reader/book/{}", book.slug);

    app.get(&url).await.assert_status(404);

    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    app.get(&url).acting_as(&researcher).await.assert_status(404);

    let verified = User::factory().with_role(UserRole::VerifiedResearcher).create().await?;
    app.get(&url).acting_as(&verified).await.assert_ok().assert_inertia();

    Ok(())
}

#[laravel::test]
async fn the_book_reader_is_reached_by_slug(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let book = Book::factory().titled("Al-Shifa").create().await?;
    let url = format!("/books/{}/reader", book.slug);

    app.get(&url).await.assert_redirect_to("/login");
    app.get(&url)
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Reader/Show")
        .equals("entity.title", "Al-Shifa");
    app.get("/books/missing/reader")
        .acting_as(&user)
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn a_manuscript_reader_receives_every_page(app: Application) -> laravel::Result<()> {
    let manuscript = Manuscript::factory().create().await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, manuscript.id)
        .titled("الصفحة الأولى")
        .ordered(1)
        .create()
        .await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, manuscript.id)
        .titled("الصفحة الثانية")
        .ordered(2)
        .create()
        .await?;

    app.get(format!("/reader/manuscript/{}", manuscript.slug))
        .await
        .assert_ok()
        .assert_inertia()
        .equals("type", "manuscript")
        .equals("siblings_content.0.title", "الصفحة الأولى")
        .equals("siblings_content.1.title", "الصفحة الثانية");

    Ok(())
}

#[laravel::test]
async fn an_authenticated_user_can_search_inside_an_entity(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let book = Book::factory().create().await?;
    let mut node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("فصل الطب")
        .create()
        .await?;
    update!(node {
        plain_text: Some("الطب يعالج الأبدان بإذن الله.".to_owned())
    })
    .await?;
    let url = format!("/reader/book/{}/search", book.slug);

    app.get(&url).await.assert_redirect_to("/login");

    app.get(format!("{url}?q=الأبدان"))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_json_path("count", 1)
        .assert_json_path("results.0.id", node.id.to_string())
        .assert_json_path("results.0.title", "فصل الطب")
        .assert_json_path("results.0.snippet", "الطب يعالج الأبدان بإذن الله.");

    app.get(&url)
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_json_path("count", 0);

    Ok(())
}

#[laravel::test]
async fn a_reader_can_save_and_move_their_reading_position(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let second_node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;

    app.post("/api/reader/position")
        .acting_as(&user)
        .json(json!({
            "entity_id": book.id,
            "entity_type": "book",
            "node_slug": node.slug,
            "scroll_offset": 120,
        }))
        .await
        .assert_ok()
        .assert_json_path("message", "تم حفظ موضع القراءة");

    let position = ReadingPosition::first_where(ReadingPosition::user_id.eq(user.id))
        .await?
        .expect("the position was stored");
    assert_eq!(position.entity_type, "book");
    assert_eq!(position.entity_id, book.id);
    assert_eq!(position.scroll_offset, 120);

    app.post("/api/reader/position")
        .acting_as(&user)
        .json(json!({
            "entity_id": book.id,
            "entity_type": "book",
            "node_slug": second_node.slug,
            "scroll_offset": 480,
        }))
        .await
        .assert_ok();

    let position = ReadingPosition::first_where(ReadingPosition::user_id.eq(user.id))
        .await?
        .expect("the position still exists");
    assert_eq!(position.scroll_offset, 480);
    assert_eq!(position.node_slug.as_deref(), Some(second_node.slug.as_str()));

    app.post("/api/reader/position")
        .acting_as(&user)
        .json(json!({
            "entity_id": book.id,
            "entity_type": "book",
            "node_slug": "missing-node",
            "scroll_offset": 480,
        }))
        .await
        .assert_status(422);
    app.post("/api/reader/position")
        .acting_as(&user)
        .json(json!({
            "entity_id": book.id,
            "entity_type": "book",
            "node_slug": node.slug,
            "scroll_offset": -1,
        }))
        .await
        .assert_status(422);

    app.post("/api/reader/position")
        .json(json!({ "entity_id": book.id, "entity_type": "book" }))
        .await
        .assert_status(401);

    Ok(())
}

#[laravel::test]
async fn the_reader_restores_a_saved_position(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let book = Book::factory().create().await?;
    ReadingPosition::factory()
        .for_entity(user.id, "book", book.id)
        .at_offset(240)
        .create()
        .await?;

    app.get(format!("/reader/book/{}", book.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("reading_position.scroll_offset", 240);

    Ok(())
}

#[laravel::test]
async fn saving_a_position_requires_a_known_entity(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.post("/api/reader/position")
        .acting_as(&user)
        .json(json!({
            "entity_id": laravel::str::Uuid::from_u128(1),
            "entity_type": "book",
            "scroll_offset": 0,
        }))
        .await
        .assert_status(404);

    Ok(())
}

#[laravel::test]
async fn media_readers_expose_playback_fields_and_timed_segments(app: Application) -> laravel::Result<()> {
    let mut audio = Audio::factory()
        .titled("Lesson One")
        .with_copy_symbol("أ")
        .create()
        .await?;
    update!(audio {
        subtitle: Some("Audio Subtitle".to_owned()),
        duration_ms: 65_000,
        file_path: Some("audio/lesson one.mp3".to_owned()),
        stream_url: Some("https://cdn.example.test/lesson.mp3".to_owned()),
    })
    .await?;
    let later = ContentNode::factory()
        .for_entity(StudioEntityType::Audio, audio.id)
        .titled("Second")
        .with_time(20_000, 30_000)
        .ordered(1)
        .create()
        .await?;
    let first = ContentNode::factory()
        .for_entity(StudioEntityType::Audio, audio.id)
        .titled("First")
        .with_time(5_000, 15_000)
        .ordered(2)
        .create()
        .await?;

    app.get(format!("/reader/audio/{}", audio.slug))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Reader/Show")
        .equals("type", "audio")
        .equals("entity.id", audio.id.to_string())
        .equals("entity.entity_type", "audio")
        .equals("entity.is_media", true)
        .equals("entity.duration_ms", 65_000)
        .equals("entity.subtitle", "Audio Subtitle")
        .equals("entity.copy_symbol", "أ")
        .equals("entity.file_path", "audio/lesson one.mp3")
        .equals("entity.stream_url", "https://cdn.example.test/lesson.mp3")
        .equals("hierarchy.0.id", first.id.to_string())
        .equals("hierarchy.0.start_ms", 5_000)
        .equals("hierarchy.0.end_ms", 15_000)
        .equals("hierarchy.1.id", later.id.to_string())
        .equals("hierarchy.1.start_ms", 20_000);

    let mut video = Video::factory().with_copy_symbol("ب").create().await?;
    update!(video {
        subtitle: Some("Video Subtitle".to_owned()),
        duration_ms: 0,
        stream_url: Some("https://cdn.example.test/clip.mp4".to_owned()),
        file_path: None,
    })
    .await?;

    app.get(format!("/reader/video/{}", video.slug))
        .await
        .assert_ok()
        .assert_inertia()
        .equals("type", "video")
        .equals("entity.entity_type", "video")
        .equals("entity.is_media", true)
        .equals("entity.duration_ms", 0)
        .equals("entity.subtitle", "Video Subtitle")
        .equals("entity.copy_symbol", "ب")
        .equals("entity.file_path", serde_json::Value::Null)
        .equals("entity.stream_url", "https://cdn.example.test/clip.mp4");

    Ok(())
}

#[laravel::test]
async fn media_readers_list_public_event_recordings(app: Application) -> laravel::Result<()> {
    let mut first = Audio::factory().with_copy_symbol("002").create().await?;
    let mut second = Audio::factory().with_copy_symbol("001").create().await?;
    let mut restricted = Audio::factory().with_copy_symbol("003").create().await?;
    update!(first {
        event_code: Some("EV-READER".to_owned()),
        file_path: Some("audio/first.mp3".to_owned()),
    })
    .await?;
    update!(second {
        event_code: Some("EV-READER".to_owned()),
        subtitle: Some("Second Copy".to_owned()),
    })
    .await?;
    update!(restricted {
        event_code: Some("EV-READER".to_owned()),
        is_restricted: true,
    })
    .await?;

    app.get(format!("/reader/audio/{}", first.slug))
        .await
        .assert_ok()
        .assert_inertia()
        .component("Reader/Show")
        .equals("event_recordings.0.id", second.id.to_string())
        .equals("event_recordings.0.copy_symbol", "001")
        .equals("event_recordings.0.subtitle", "Second Copy")
        .equals("event_recordings.1.id", first.id.to_string())
        .equals("event_recordings.1.copy_symbol", "002")
        .equals("event_recordings.1.file_path", "audio/first.mp3")
        .missing("event_recordings.2");

    Ok(())
}

#[laravel::test]
async fn manuscript_pages_strip_unsafe_html_from_stored_content(app: Application) -> laravel::Result<()> {
    let manuscript = Manuscript::factory().create().await?;
    let mut page = ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, manuscript.id)
        .create()
        .await?;
    update!(page {
        content_html: Some("<p>safe</p><script>alert(1)</script><img src=\"x\" onerror=\"alert(2)\">".to_owned())
    })
    .await?;

    app.get(format!("/reader/manuscript/{}", manuscript.slug))
        .await
        .assert_ok()
        .assert_inertia()
        .equals("siblings_content.0.html_content", "<p>safe</p><img src=\"x\">");

    Ok(())
}

#[laravel::test]
async fn reader_hierarchy_lists_children_under_their_parent_before_siblings(app: Application) -> laravel::Result<()> {
    let book = Book::factory().create().await?;
    let root = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الجذر")
        .ordered(1)
        .create()
        .await?;
    let _sibling = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الأخ")
        .ordered(2)
        .create()
        .await?;
    let _child = create!(ContentNode {
        entity_type: StudioEntityType::Book,
        entity_id: book.id,
        parent_id: Some(root.id),
        node_type: app::models::ContentNodeKind::Chapter,
        title: "الابن",
        slug: "child-node",
        order: 5,
    })
    .await?;

    app.get(format!("/reader/book/{}", book.slug))
        .await
        .assert_ok()
        .assert_inertia()
        .equals("hierarchy.0.title", "الجذر")
        .equals("hierarchy.1.title", "الابن")
        .equals("hierarchy.2.title", "الأخ");

    Ok(())
}
