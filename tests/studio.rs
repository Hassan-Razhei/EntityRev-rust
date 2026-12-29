use app::models::{Audio, Book, ContentNode, Manuscript, NodeRevision, StudioEntityType, User, UserRole, Video};
use laravel::http::client::Attachment;
use laravel::model::{create, update};
use laravel::storage;
use laravel::testing::prelude::*;

fn studio_url(kind: &str, slug: &str) -> String {
    format!("/studio/{kind}/{slug}")
}

fn node_url(kind: &str, slug: &str, node: &ContentNode) -> String {
    format!("/studio/{kind}/{slug}/{}", node.id)
}

async fn acquire_node_lock(app: &Application, user: &User, node: &ContentNode) -> String {
    let response = app
        .post("/api/studio/locks")
        .acting_as(user)
        .json(json!({ "node_id": node.id }))
        .await;
    let data = response.assert_ok().json();

    data["lock_token"].as_str().expect("the lock has a token").to_owned()
}

async fn acquire_document_lock(
    app: &Application,
    user: &User,
    entity_type: &str,
    entity_id: laravel::str::Uuid,
) -> String {
    let response = app
        .post("/api/document-locks")
        .acting_as(user)
        .json(json!({ "entity_type": entity_type, "entity_id": entity_id }))
        .await;
    let data = response.assert_ok().json();

    data["lock_token"].as_str().expect("the lock has a token").to_owned()
}

#[laravel::test]
async fn a_guest_is_redirected_from_the_studio(app: Application) -> laravel::Result<()> {
    let book = Book::factory().create().await?;

    app.get(studio_url("book", &book.slug))
        .await
        .assert_redirect_to("/login");
    app.post("/api/studio/locks")
        .json(json!({ "node_id": book.id }))
        .await
        .assert_status(401);

    Ok(())
}

#[laravel::test]
async fn only_studio_roles_may_open_the_editor(app: Application) -> laravel::Result<()> {
    let book = Book::factory().create().await?;
    let url = studio_url("book", &book.slug);

    for role in [UserRole::Researcher, UserRole::Cataloger, UserRole::Guest] {
        let user = User::factory().with_role(role).create().await?;
        app.get(&url).acting_as(&user).await.assert_status(403);
    }

    for role in [
        UserRole::Transcriber,
        UserRole::Editor,
        UserRole::ChiefEditor,
        UserRole::SuperAdmin,
    ] {
        let user = User::factory().with_role(role).create().await?;
        app.get(&url).acting_as(&user).await.assert_ok().assert_inertia();
    }

    Ok(())
}

#[laravel::test]
async fn the_editor_renders_the_entity_and_its_tree(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Transcriber).create().await?;
    let book = Book::factory().titled("Al-Shifa").create().await?;
    let first = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الباب الأول")
        .ordered(1)
        .create()
        .await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الباب الثاني")
        .ordered(2)
        .create()
        .await?;

    let url = studio_url("book", &book.slug);
    let response = app.get(&url).acting_as(&user).await;
    response
        .assert_ok()
        .assert_inertia()
        .component("Studio/Show")
        .equals("entity.title", "Al-Shifa")
        .equals("entity.entity_type", "book")
        .equals("is_full_view", true)
        .equals("nodes.0.title", "الباب الأول")
        .equals("nodes.1.title", "الباب الثاني")
        .equals("content_node", serde_json::Value::Null)
        .has("full_content");

    // A specific node opens in single-node mode, by id and by slug.
    for identifier in [first.id.to_string(), first.slug.clone()] {
        let response = app.get(format!("{url}/{identifier}")).acting_as(&user).await;
        response
            .assert_ok()
            .assert_inertia()
            .equals("is_full_view", false)
            .equals("content_node.id", first.id.to_string())
            .equals("active_child_id", first.id.to_string());
    }

    app.get(format!("{url}/missing"))
        .acting_as(&user)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn studio_entity_props_include_original_title_for_books_and_manuscripts(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let mut book = Book::factory().titled("Al-Shifa").create().await?;
    update!(book {
        original_title: Some("كتاب الشفاء".to_owned())
    })
    .await?;
    let mut manuscript = Manuscript::factory().titled("1503-2").create().await?;
    update!(manuscript {
        original_title: Some("مفتاح الفايض في علم الفرايض".to_owned())
    })
    .await?;
    let audio = Audio::factory().create().await?;
    let video = Video::factory().create().await?;

    app.get(studio_url("book", &book.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.original_title", "كتاب الشفاء");
    app.get(studio_url("manuscript", &manuscript.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.original_title", "مفتاح الفايض في علم الفرايض");
    app.get(studio_url("audio", &audio.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.original_title", serde_json::Value::Null);
    app.get(studio_url("video", &video.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.original_title", serde_json::Value::Null);

    Ok(())
}

#[laravel::test]
async fn studio_entity_props_include_copy_symbol_for_manuscripts_and_media(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let manuscript = Manuscript::factory().with_copy_symbol("أ").create().await?;
    let audio = Audio::factory().with_copy_symbol("ج-1").create().await?;
    let video = Video::factory().with_copy_symbol("د-2").create().await?;

    app.get(studio_url("book", &book.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.copy_symbol", serde_json::Value::Null);
    app.get(studio_url("manuscript", &manuscript.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.copy_symbol", "أ");
    app.get(studio_url("audio", &audio.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.copy_symbol", "ج-1");
    app.get(studio_url("video", &video.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.copy_symbol", "د-2");

    Ok(())
}

#[laravel::test]
async fn studio_entity_props_include_subtitle_for_books_and_media(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let mut book = Book::factory().create().await?;
    update!(book {
        subtitle: Some("Book Subtitle".to_owned())
    })
    .await?;
    let manuscript = Manuscript::factory().create().await?;
    let mut audio = Audio::factory().create().await?;
    update!(audio {
        subtitle: Some("Audio Subtitle".to_owned())
    })
    .await?;
    let mut video = Video::factory().create().await?;
    update!(video {
        subtitle: Some("Video Subtitle".to_owned())
    })
    .await?;

    app.get(studio_url("book", &book.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.subtitle", "Book Subtitle");
    app.get(studio_url("manuscript", &manuscript.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.subtitle", serde_json::Value::Null);
    app.get(studio_url("audio", &audio.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.subtitle", "Audio Subtitle");
    app.get(studio_url("video", &video.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.subtitle", "Video Subtitle");

    Ok(())
}

#[laravel::test]
async fn studio_event_recordings_list_other_copies_of_the_same_event(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let mut first = Audio::factory().with_copy_symbol("002").create().await?;
    let mut second = Audio::factory().with_copy_symbol("001").create().await?;
    let mut restricted = Audio::factory().with_copy_symbol("003").create().await?;
    let mut other = Audio::factory().with_copy_symbol("004").create().await?;
    update!(first {
        event_code: Some("EV-STUDIO".to_owned()),
        file_path: Some("audio/two.mp3".to_owned()),
        duration_ms: 42_000,
        format: "mp3".to_owned(),
        sample_rate: Some(44_100),
        channels: "Stereo".to_owned(),
        cover_path: Some("covers/two.jpg".to_owned()),
    })
    .await?;
    update!(second {
        event_code: Some("EV-STUDIO".to_owned())
    })
    .await?;
    update!(restricted {
        event_code: Some("EV-STUDIO".to_owned()),
        is_restricted: true,
    })
    .await?;
    update!(other {
        event_code: Some("EV-OTHER".to_owned())
    })
    .await?;

    app.get(studio_url("audio", &first.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("event_recordings.0.id", second.id.to_string())
        .equals("event_recordings.0.copy_symbol", "001")
        .equals("event_recordings.1.id", first.id.to_string())
        .equals("event_recordings.1.copy_symbol", "002")
        .equals("event_recordings.1.file_path", "audio/two.mp3")
        .equals("event_recordings.1.duration_ms", 42_000)
        .equals("event_recordings.1.format", "mp3")
        .equals("event_recordings.1.channels", "Stereo")
        .equals("event_recordings.1.sample_rate", 44_100)
        .equals("event_recordings.1.cover_path", "covers/two.jpg")
        .equals("event_recordings.2.id", restricted.id.to_string())
        .equals("event_recordings.2.copy_symbol", "003");

    Ok(())
}

#[laravel::test]
async fn studio_props_include_the_visual_map_for_each_entity_type(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    let book = Book::factory().create().await?;
    app.get(studio_url("book", &book.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Studio/Show")
        .equals(
            "visual_map",
            json!({
                "sub-book": { "tag": "h1", "behavior": "container", "label": "كتاب فرعي" },
                "volume": { "tag": "h2", "behavior": "container", "label": "مجلد" },
                "part": { "tag": "h2", "behavior": "container", "label": "جزء" },
                "bab": { "tag": "h3", "behavior": "container", "label": "باب" },
                "chapter": { "tag": "h4", "behavior": "container", "label": "فصل" },
            }),
        );

    let manuscript = Manuscript::factory().create().await?;
    app.get(studio_url("manuscript", &manuscript.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals(
            "visual_map",
            json!({
                "folio": { "tag": "h4", "behavior": "marker", "label": "ورقة" },
                "page": { "tag": "h4", "behavior": "marker", "label": "صفحة" },
            }),
        );

    let audio = Audio::factory().create().await?;
    app.get(studio_url("audio", &audio.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals(
            "visual_map",
            json!({
                "segment": { "tag": "h4", "behavior": "marker", "label": "مقطع" },
            }),
        );

    let video = Video::factory().create().await?;
    app.get(studio_url("video", &video.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals(
            "visual_map",
            json!({
                "segment": { "tag": "h4", "behavior": "marker", "label": "مقطع" },
                "scene": { "tag": "h4", "behavior": "marker", "label": "مشهد" },
            }),
        );

    Ok(())
}

#[laravel::test]
async fn the_manuscript_studio_embeds_the_manuscripter_payload(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let mut manuscript = Manuscript::factory().titled("Al-Shifa").create().await?;
    update!(manuscript {
        work_code: Some("SHIFA-1".to_owned()),
        cover_path: Some("covers/shifa.jpg".to_owned()),
    })
    .await?;
    let mut first = ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, manuscript.id)
        .titled("الصفحة الأولى")
        .ordered(1)
        .create()
        .await?;
    update!(first {
        metadata: json!({ "image_url": "manuscripts/shifa/page-1.jpg" })
    })
    .await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, manuscript.id)
        .titled("الصفحة الثانية")
        .ordered(2)
        .create()
        .await?;

    let mut sibling = Manuscript::factory().titled("نسخة أخرى").create().await?;
    update!(sibling {
        work_code: Some("SHIFA-1".to_owned())
    })
    .await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Manuscript, sibling.id)
        .titled("صفحة النسخة")
        .ordered(1)
        .create()
        .await?;

    app.get(studio_url("manuscript", &manuscript.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Studio/Show")
        .equals("manuscript.id", manuscript.id.to_string())
        .equals("manuscript.children.0.title", "الصفحة الأولى")
        .equals("manuscript.children.1.title", "الصفحة الثانية")
        .equals(
            "manuscript.children.0.image_url",
            "/stream/image/manuscripts/shifa/page-1.jpg",
        )
        .equals("manuscript.children.1.image_url", "/stream/image/covers/shifa.jpg")
        .equals("siblings.0.title", "نسخة أخرى")
        .equals("siblings.0.children.0.title", "صفحة النسخة");

    let book = Book::factory().create().await?;
    app.get(studio_url("book", &book.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("manuscript", serde_json::Value::Null)
        .equals("siblings", serde_json::json!([]));

    Ok(())
}

#[laravel::test]
async fn an_unknown_type_or_slug_is_not_found(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;

    app.get("/studio/poem/anything")
        .acting_as(&user)
        .await
        .assert_not_found();
    app.get(studio_url("book", "does-not-exist"))
        .acting_as(&user)
        .await
        .assert_not_found();
    app.get(studio_url("manuscript", &book.slug))
        .acting_as(&user)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn media_nodes_are_listed_in_recording_order(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let audio = Audio::factory().create().await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Audio, audio.id)
        .titled("الثاني زمنياً")
        .with_time(9_000, 12_000)
        .ordered(1)
        .create()
        .await?;
    ContentNode::factory()
        .for_entity(StudioEntityType::Audio, audio.id)
        .titled("الأول زمنياً")
        .with_time(1_000, 4_000)
        .ordered(2)
        .create()
        .await?;

    app.get(studio_url("audio", &audio.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("nodes.0.title", "الأول زمنياً")
        .equals("nodes.0.start_ms", 1_000)
        .equals("nodes.0.end_ms", 4_000)
        .equals("nodes.1.title", "الثاني زمنياً")
        .equals("nodes.1.start_ms", 9_000);

    Ok(())
}

#[laravel::test]
async fn media_entities_expose_their_playback_urls(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    let mut audio = Audio::factory().create().await?;
    update!(audio {
        duration_ms: 120_000,
        stream_url: Some("https://cdn.example.com/audio/lecture.mp3".to_owned()),
        file_path: Some("audio/lecture.mp3".to_owned()),
    })
    .await?;

    app.get(studio_url("audio", &audio.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.stream_url", "https://cdn.example.com/audio/lecture.mp3")
        .equals("entity.file_path", "audio/lecture.mp3")
        .equals("entity.duration_ms", 120_000);

    let mut video = Video::factory().create().await?;
    update!(video {
        duration_ms: 90_000,
        stream_url: Some("https://cdn.example.com/video/lecture.mp4".to_owned()),
        file_path: Some("video/lecture.mp4".to_owned()),
    })
    .await?;

    app.get(studio_url("video", &video.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.stream_url", "https://cdn.example.com/video/lecture.mp4")
        .equals("entity.file_path", "video/lecture.mp4")
        .equals("entity.duration_ms", 90_000);

    let book = Book::factory().create().await?;

    app.get(studio_url("book", &book.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("entity.stream_url", serde_json::Value::Null)
        .equals("entity.file_path", serde_json::Value::Null);

    Ok(())
}

#[laravel::test]
async fn saving_a_node_requires_its_lock(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("فصل")
        .create()
        .await?;

    app.post(format!("{}/save", node_url("book", &book.slug, &node)))
        .acting_as(&user)
        .json(json!({ "content": { "html": "<p>نص</p>" } }))
        .await
        .assert_status(423)
        .assert_json_path("code", "lock_conflict");

    Ok(())
}

#[laravel::test]
async fn the_holder_saves_content_and_creates_milestone_revisions(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("فصل")
        .create()
        .await?;
    let token = acquire_node_lock(&app, &user, &node).await;
    let url = format!("{}/save", node_url("book", &book.slug, &node));

    app.post(&url)
        .acting_as(&user)
        .json(json!({
            "content": { "html": "<p>مرحبا بالعالم</p>" },
            "save_mode": "milestone",
            "summary": "أول حفظ",
            "lock_token": token,
        }))
        .await
        .assert_ok()
        .assert_json_path("message", "تم الحفظ بنجاح");

    let saved = ContentNode::find(node.id).await?.expect("the node still exists");
    assert_eq!(saved.content_html.as_deref(), Some("<p>مرحبا بالعالم</p>"));
    assert_eq!(saved.plain_text.as_deref(), Some("مرحبا بالعالم"));
    assert_eq!(saved.word_count, 2);
    assert!(saved.is_manually_edited);
    assert_eq!(saved.last_editor_id, Some(user.id));
    assert_eq!(saved.content_hash.as_deref().map(str::len), Some(64));

    let revisions = NodeRevision::query()
        .filter(NodeRevision::node_id.eq(node.id))
        .get()
        .await?;
    assert_eq!(revisions.len(), 1);
    assert_eq!(revisions[0].version_number, 1);
    assert_eq!(revisions[0].change_summary.as_deref(), Some("أول حفظ"));

    // An unchanged milestone does not duplicate the hash.
    app.post(&url)
        .acting_as(&user)
        .json(json!({
            "content": { "html": "<p>مرحبا بالعالم</p>" },
            "save_mode": "milestone",
            "lock_token": token,
        }))
        .await
        .assert_ok();

    assert_eq!(
        NodeRevision::query()
            .filter(NodeRevision::node_id.eq(node.id))
            .count()
            .await?,
        1
    );

    Ok(())
}

#[laravel::test]
async fn another_users_lock_token_is_refused(app: Application) -> laravel::Result<()> {
    let holder = User::factory().with_role(UserRole::Editor).create().await?;
    let intruder = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let token = acquire_node_lock(&app, &holder, &node).await;

    app.post(format!("{}/save", node_url("book", &book.slug, &node)))
        .acting_as(&intruder)
        .json(json!({ "content": { "html": "<p>خلسة</p>" }, "lock_token": token }))
        .await
        .assert_status(423)
        .assert_json_path("locked_by", holder.id.to_string());

    Ok(())
}

#[laravel::test]
async fn versions_are_listed_previewed_and_restored(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let token = acquire_node_lock(&app, &user, &node).await;
    let save_url = format!("{}/save", node_url("book", &book.slug, &node));

    for html in ["<p>الإصدار الأول</p>", "<p>الإصدار الثاني</p>"] {
        app.post(&save_url)
            .acting_as(&user)
            .json(json!({
                "content": { "html": html },
                "save_mode": "milestone",
                "lock_token": token,
            }))
            .await
            .assert_ok();
    }

    let versions_url = format!("{}/versions", node_url("book", &book.slug, &node));
    app.get(&versions_url)
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_json_path("contentVersionsCount", 2)
        .assert_json_path("contentVersions.0.version_number", 2)
        .assert_json_path("contentVersions.1.version_number", 1);

    app.get(format!("{versions_url}/1"))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_json_path("content_html", "<p>الإصدار الأول</p>");

    app.get(format!("{versions_url}/99"))
        .acting_as(&user)
        .await
        .assert_not_found();

    app.post(format!("{versions_url}/1/restore"))
        .acting_as(&user)
        .json(json!({ "lock_token": token }))
        .await
        .assert_ok()
        .assert_json_path("version_number", 1);

    let restored = ContentNode::find(node.id).await?.expect("the node still exists");
    assert_eq!(restored.content_html.as_deref(), Some("<p>الإصدار الأول</p>"));

    Ok(())
}

#[laravel::test]
async fn a_full_view_save_is_split_back_over_the_nodes(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let first = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الأول")
        .ordered(1)
        .create()
        .await?;
    let second = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الثاني")
        .ordered(2)
        .create()
        .await?;
    let document_token = acquire_document_lock(&app, &user, "book", book.id).await;
    let url = format!("{}/save", studio_url("book", &book.slug));

    let html = format!(
        "<h4 class=\"structure-marker\" data-id=\"{}\">الأول</h4><p>متن أول</p><p><br/></p>\
         <h4 class=\"structure-marker\" data-id=\"{}\">الثاني</h4><p>متن ثانٍ</p>",
        first.id, second.id
    );

    app.post(&url)
        .acting_as(&user)
        .json(json!({
            "content": { "html": html },
            "document_lock_token": document_token,
        }))
        .await
        .assert_ok()
        .assert_json_path("updated_count", 2);

    assert_eq!(
        ContentNode::find(first.id)
            .await?
            .expect("the first node exists")
            .content_html
            .as_deref(),
        Some("<p>متن أول</p>")
    );
    assert_eq!(
        ContentNode::find(second.id)
            .await?
            .expect("the second node exists")
            .content_html
            .as_deref(),
        Some("<p>متن ثانٍ</p>")
    );

    // Stale base hashes are refused with the list of changed nodes.
    app.post(&url)
        .acting_as(&user)
        .json(json!({
            "content": { "html": "<h4 class=\"structure-marker\" data-id=\"x\">x</h4>" },
            "document_lock_token": document_token,
            "base_content_hashes": { first.id.to_string(): "not-the-current-hash" },
        }))
        .await
        .assert_status(409)
        .assert_json_path("code", "stale_content")
        .assert_json_path("stale_nodes.0", first.id.to_string());

    // A document with several nodes and no markers is rejected.
    app.post(&url)
        .acting_as(&user)
        .json(json!({
            "content": { "html": "<p>بلا علامات</p>" },
            "document_lock_token": document_token,
        }))
        .await
        .assert_status(422)
        .assert_json_path("code", "no_segments");

    // A document lock is mandatory for the full view.
    app.post(&url)
        .acting_as(&user)
        .json(json!({ "content": { "html": "<p>بلا قفل</p>" } }))
        .await
        .assert_status(423);

    Ok(())
}

#[laravel::test]
async fn book_children_are_saved_and_restored_through_the_api(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let token = acquire_node_lock(&app, &user, &node).await;
    let save_url = format!("/api/book-children/{}/save", node.id);

    app.post(&save_url)
        .acting_as(&user)
        .json(json!({
            "content_html": "<p>أول محتوى</p>",
            "save_mode": "milestone",
            "lock_token": token,
        }))
        .await
        .assert_ok();

    app.post(&save_url)
        .acting_as(&user)
        .json(json!({
            "content_html": "<p>ثاني محتوى</p>",
            "lock_token": token,
        }))
        .await
        .assert_ok();

    app.post(format!("/api/book-children/{}/restore/1", node.id))
        .acting_as(&user)
        .json(json!({ "lock_token": token }))
        .await
        .assert_ok()
        .assert_json_path("version_number", 1);

    assert_eq!(
        ContentNode::find(node.id)
            .await?
            .expect("the node exists")
            .content_html
            .as_deref(),
        Some("<p>أول محتوى</p>")
    );

    Ok(())
}

#[laravel::test]
async fn content_nodes_are_added_with_the_next_order(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let url = format!("{}/nodes", studio_url("book", &book.slug));

    app.post(&url)
        .acting_as(&user)
        .json(json!({ "type": "chapter", "title": "الفصل الأول" }))
        .await
        .assert_ok();

    app.post(&url)
        .acting_as(&user)
        .json(json!({ "type": "bab", "title": "الباب الثاني" }))
        .await
        .assert_ok();

    let nodes = ContentNode::query()
        .filter(ContentNode::entity_id.eq(book.id))
        .order_by(ContentNode::order)
        .get()
        .await?;
    assert_eq!(nodes.len(), 2);
    assert_eq!(nodes[0].order, 1);
    assert_eq!(nodes[0].node_type, app::models::ContentNodeKind::Chapter);
    assert_eq!(nodes[1].order, 2);

    // A manuscript page is not a valid book node.
    app.post(&url)
        .acting_as(&user)
        .json(json!({ "type": "page", "title": "صفحة" }))
        .await
        .assert_status(422);

    Ok(())
}

#[laravel::test]
async fn a_segment_cannot_start_after_the_recording_ends(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let mut audio = Audio::factory().create().await?;
    update!(audio { duration_ms: 5_000 }).await?;

    app.post("/api/segments")
        .acting_as(&user)
        .json(json!({
            "entity_id": audio.id,
            "entity_type": "audio",
            "title": "مقطع متأخر",
            "start_time": 10,
        }))
        .await
        .assert_status(422);

    app.post(format!("{}/nodes", studio_url("audio", &audio.slug)))
        .acting_as(&user)
        .json(json!({ "type": "segment", "title": "عقدة متأخرة", "time": 10 }))
        .await
        .assert_status(422);

    Ok(())
}

#[laravel::test]
async fn the_editor_records_the_last_studio_position(app: Application) -> laravel::Result<()> {
    let mut user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;

    app.get(node_url("book", &book.slug, &node))
        .acting_as(&user)
        .await
        .assert_ok();

    user.refresh().await?;
    assert_eq!(user.last_studio_type.as_deref(), Some("book"));
    assert_eq!(user.last_studio_slug.as_deref(), Some(book.slug.as_str()));
    assert_eq!(user.last_studio_child_id.as_deref(), Some(node.id.to_string().as_str()));

    Ok(())
}

#[laravel::test]
async fn studio_staff_can_upload_an_attachment(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Transcriber).create().await?;
    let disk = storage::fake("public")?;

    let response = app
        .post("/studio/uploads")
        .acting_as(&user)
        .attach("file", Attachment::fake_image("diagram.png", 32, 32))
        .await;

    let data = response.assert_ok().json();
    let path = data["path"].as_str().expect("the response names the stored path");

    assert!(path.starts_with(&format!("uploads/{}", user.id)));
    assert_eq!(data["mime"], "image/png");
    assert_eq!(data["name"], "diagram.png");
    assert!(data["url"].as_str().is_some_and(|url| url.contains(path)));
    disk.assert_exists(path).await;

    Ok(())
}

#[laravel::test]
async fn an_unsupported_attachment_type_is_rejected(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    storage::fake("public")?;

    app.post("/studio/uploads")
        .acting_as(&user)
        .attach("file", Attachment::from_data(b"plain text".to_vec(), "notes.txt"))
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    Ok(())
}

#[laravel::test]
async fn studio_uploads_require_a_file_and_accept_supported_documents(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let disk = storage::fake("public")?;

    app.post("/studio/uploads")
        .acting_as(&user)
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    let response = app
        .post("/studio/uploads")
        .acting_as(&user)
        .attach("file", Attachment::from_data(b"%PDF-1.4".to_vec(), "notes.pdf"))
        .await;
    let data = response.assert_ok().json();
    let path = data["path"].as_str().expect("the response names the stored path");

    assert!(path.starts_with(&format!("uploads/{}", user.id)));
    assert_eq!(data["name"], "notes.pdf");
    assert_eq!(data["size"], 8);
    disk.assert_exists(path).await;

    Ok(())
}

#[laravel::test]
async fn resume_returns_to_the_last_position_or_the_first_book(app: Application) -> laravel::Result<()> {
    let mut user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;

    // Without a saved position the first book opens in full view.
    app.get("/studio/resume")
        .acting_as(&user)
        .await
        .assert_redirect_to(format!("/studio/book/{}", book.slug));

    update!(user {
        last_studio_type: "book",
        last_studio_slug: &book.slug,
        last_studio_child_id: Some(node.id.to_string()),
    })
    .await?;

    app.get("/studio/resume")
        .acting_as(&user)
        .await
        .assert_redirect_to(format!("/studio/book/{}/{}", book.slug, node.id));

    // A stale position falls back to the first book instead of a 404.
    update!(user {
        last_studio_slug: "no-longer-there"
    })
    .await?;

    app.get("/studio/resume")
        .acting_as(&user)
        .await
        .assert_redirect_to(format!("/studio/book/{}", book.slug));

    Ok(())
}

#[laravel::test]
async fn resume_falls_back_to_the_dashboard_without_books(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;

    app.get("/studio/resume")
        .acting_as(&user)
        .await
        .assert_redirect_to("/dashboard");

    Ok(())
}

#[laravel::test]
async fn the_full_child_route_saves_the_whole_document(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let first = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الأول")
        .ordered(1)
        .create()
        .await?;
    let second = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الثاني")
        .ordered(2)
        .create()
        .await?;
    let document_token = acquire_document_lock(&app, &user, "book", book.id).await;
    let url = format!("/studio/book/{}/full/save", book.slug);

    let html = format!(
        "<h4 class=\"structure-marker\" data-id=\"{}\">الأول</h4><p>متن أول جديد</p>\
         <h4 class=\"structure-marker\" data-id=\"{}\">الثاني</h4><p>متن ثانٍ جديد</p>",
        first.id, second.id
    );

    app.post(&url)
        .acting_as(&user)
        .json(json!({
            "content": { "html": html },
            "document_lock_token": document_token,
        }))
        .await
        .assert_ok()
        .assert_json_path("updated_count", 2);

    assert_eq!(
        ContentNode::find(first.id)
            .await?
            .expect("the first node exists")
            .content_html
            .as_deref(),
        Some("<p>متن أول جديد</p>")
    );

    // A token that does not match the held document lock changes nothing.
    app.post(&url)
        .acting_as(&user)
        .json(json!({
            "content": { "html": format!("<h4 class=\"structure-marker\" data-id=\"{}\">الأول</h4><p>كتابة مرفوضة</p>", first.id) },
            "document_lock_token": "not-the-held-token",
        }))
        .await
        .assert_status(423)
        .assert_json_path("code", "lock_conflict");

    assert_eq!(
        ContentNode::find(first.id)
            .await?
            .expect("the first node exists")
            .content_html
            .as_deref(),
        Some("<p>متن أول جديد</p>")
    );

    Ok(())
}

#[laravel::test]
async fn a_full_view_save_rolls_back_when_the_focused_nodes_lock_is_stale(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let first = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الأول")
        .ordered(1)
        .create()
        .await?;
    let second = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("الثاني")
        .ordered(2)
        .create()
        .await?;
    acquire_node_lock(&app, &user, &second).await;
    let document_token = acquire_document_lock(&app, &user, "book", book.id).await;

    let html = format!(
        "<h4 class=\"structure-marker\" data-id=\"{}\">الأول</h4><p>أول جديد</p>\
         <h4 class=\"structure-marker\" data-id=\"{}\">الثاني</h4><p>ثانٍ جديد</p>",
        first.id, second.id
    );

    app.post(format!("/studio/book/{}/save", book.slug))
        .acting_as(&user)
        .json(json!({
            "content": { "html": html },
            "lock_token": "wrong-lock-token",
            "lock_node_id": second.id,
            "document_lock_token": document_token,
        }))
        .await
        .assert_status(423)
        .assert_json_path("code", "lock_conflict");

    for (id, expected) in [(first.id, "الأول"), (second.id, "الثاني")] {
        let node = ContentNode::find(id).await?.expect("the node exists");
        assert!(node.content_html.is_none() || node.content_html.as_deref() == Some("<p></p>"));
        assert_eq!(node.title, expected);
    }

    Ok(())
}

#[laravel::test]
async fn version_history_ignores_revisions_of_other_node_types(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let token = acquire_node_lock(&app, &user, &node).await;

    app.post(format!("{}/save", node_url("book", &book.slug, &node)))
        .acting_as(&user)
        .json(json!({
            "content": { "html": "<p>محتوى أصلي</p>" },
            "save_mode": "milestone",
            "lock_token": token,
        }))
        .await
        .assert_ok();

    create!(NodeRevision {
        node_type: "different_revision",
        node_id: node.id,
        content_hash: "f".repeat(64),
        title: "مراجعة من نوع آخر",
    })
    .await?;

    app.get(format!("{}/versions", node_url("book", &book.slug, &node)))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_json_path("contentVersionsCount", 1)
        .assert_json_path("contentVersions.0.version_number", 1);

    app.get(format!("{}/versions/2", node_url("book", &book.slug, &node)))
        .acting_as(&user)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn a_lock_only_authorizes_its_own_node(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let first = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let second = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let token = acquire_node_lock(&app, &user, &first).await;

    app.post(format!("{}/save", node_url("book", &book.slug, &second)))
        .acting_as(&user)
        .json(json!({ "content": { "html": "<p>خلسة</p>" }, "lock_token": token }))
        .await
        .assert_status(423)
        .assert_json_path("code", "lock_conflict");

    let untouched = ContentNode::find(second.id).await?.expect("the node exists");
    assert!(untouched.content_html.is_none());

    Ok(())
}

#[laravel::test]
async fn uploads_are_limited_to_studio_staff_and_the_size_limit(app: Application) -> laravel::Result<()> {
    storage::fake("public")?;

    app.post("/studio/uploads")
        .attach("file", Attachment::fake_image("diagram.png", 8, 8))
        .await
        .assert_redirect_to("/login");

    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    app.post("/studio/uploads")
        .acting_as(&researcher)
        .attach("file", Attachment::fake_image("diagram.png", 8, 8))
        .await
        .assert_status(403);

    let transcriber = User::factory().with_role(UserRole::Transcriber).create().await?;
    app.post("/studio/uploads")
        .acting_as(&transcriber)
        .attach("file", Attachment::fake("huge.png", 11_000))
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    Ok(())
}

#[laravel::test]
async fn only_studio_roles_may_reach_the_editor_apis(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;

    app.post(format!("{}/save", node_url("book", &book.slug, &node)))
        .acting_as(&researcher)
        .json(json!({}))
        .await
        .assert_status(403);
    app.get(format!("{}/versions", node_url("book", &book.slug, &node)))
        .acting_as(&researcher)
        .await
        .assert_status(403);
    app.post(format!("{}/nodes", studio_url("book", &book.slug)))
        .acting_as(&researcher)
        .json(json!({ "type": "chapter", "title": "فصل" }))
        .await
        .assert_status(403);
    app.post(format!("/api/book-children/{}/save", node.id))
        .acting_as(&researcher)
        .json(json!({}))
        .await
        .assert_status(403);
    app.post("/api/document-locks")
        .acting_as(&researcher)
        .json(json!({ "entity_type": "book", "entity_id": book.id }))
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn malicious_html_is_sanitized_on_save_and_when_rendering_legacy_content(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .titled("فصل")
        .create()
        .await?;
    let token = acquire_node_lock(&app, &user, &node).await;

    app.post(format!("{}/save", node_url("book", &book.slug, &node)))
        .acting_as(&user)
        .json(json!({
            "content": {
                "html": "<p onclick=\"alert(1)\">ok</p><script>alert(2)</script><a href=\"javascript:alert(3)\">bad</a><img src=\"x\" onerror=\"alert(4)\">"
            },
            "lock_token": token,
        }))
        .await
        .assert_ok();

    let saved = ContentNode::find(node.id).await?.expect("the node exists");
    assert_eq!(
        saved.content_html.as_deref(),
        Some("<p>ok</p><a>bad</a><img src=\"x\">")
    );

    let mut legacy = node.clone();
    update!(legacy {
        content_html: Some("<p>legacy<script>alert(1)</script><img src=\"x\" onerror=\"alert(2)\"></p>".to_owned())
    })
    .await?;

    app.get(format!("/reader/book/{}/{}", book.slug, legacy.slug))
        .await
        .assert_ok()
        .assert_inertia()
        .equals("html_content", "<p>legacy<img src=\"x\"></p>");

    Ok(())
}

#[laravel::test]
async fn restricted_entities_are_closed_to_studio_staff_without_clearance(app: Application) -> laravel::Result<()> {
    let mut book = Book::factory().create().await?;
    update!(book { is_restricted: true }).await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let transcriber = User::factory().with_role(UserRole::Transcriber).create().await?;
    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    let url = studio_url("book", &book.slug);

    app.get(&url).acting_as(&transcriber).await.assert_status(403);
    app.get(format!("{}/{}", url, node.id))
        .acting_as(&transcriber)
        .await
        .assert_status(403);
    app.post(format!("{}/nodes", url))
        .acting_as(&transcriber)
        .json(json!({ "type": "chapter", "title": "فصل" }))
        .await
        .assert_status(403);
    app.get(format!("{}/{}/versions", url, node.id))
        .acting_as(&transcriber)
        .await
        .assert_status(403);
    app.post(format!("{}/{}/save", url, node.id))
        .acting_as(&transcriber)
        .json(json!({ "content": { "html": "<p>x</p>" } }))
        .await
        .assert_status(403);
    app.post("/api/studio/locks")
        .acting_as(&transcriber)
        .json(json!({ "node_id": node.id }))
        .await
        .assert_status(403);
    app.post("/api/document-locks")
        .acting_as(&transcriber)
        .json(json!({ "entity_type": "book", "entity_id": book.id }))
        .await
        .assert_status(403);

    app.get(&url).acting_as(&editor).await.assert_ok().assert_inertia();

    Ok(())
}

#[laravel::test]
async fn studio_uploads_reject_active_content_disguised_as_an_image(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    storage::fake("public")?;

    app.post("/studio/uploads")
        .acting_as(&user)
        .attach(
            "file",
            Attachment::from_data(b"<html><script>alert(1)</script></html>".to_vec(), "diagram.jpg"),
        )
        .await
        .assert_redirect()
        .assert_invalid(&["file"]);

    Ok(())
}

#[laravel::test]
async fn restoring_a_revision_restores_title_footnotes_and_records_a_milestone(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let token = acquire_node_lock(&app, &user, &node).await;
    let save_url = format!("{}/save", node_url("book", &book.slug, &node));
    let first_footnotes = json!({
        "f1": { "type": "comment", "preview": "first", "content_json": { "type": "doc", "content": [] } }
    });
    let second_footnotes = json!({
        "f2": { "type": "comment", "preview": "second", "content_json": { "type": "doc", "content": [] } }
    });

    for (title, html, footnotes) in [
        ("الأول", "<p>first</p>", first_footnotes.clone()),
        ("الثاني", "<p>second</p>", second_footnotes),
    ] {
        app.post(&save_url)
            .acting_as(&user)
            .json(json!({
                "title": title,
                "content": { "html": html },
                "footnotes": footnotes,
                "save_mode": "milestone",
                "lock_token": token,
            }))
            .await
            .assert_ok();
    }

    let versions_url = format!("{}/versions", node_url("book", &book.slug, &node));
    app.post(format!("{versions_url}/1/restore"))
        .acting_as(&user)
        .json(json!({ "lock_token": token }))
        .await
        .assert_ok();

    let restored = ContentNode::find(node.id).await?.expect("the node exists");
    assert_eq!(restored.title, "الأول");
    assert_eq!(restored.content_html.as_deref(), Some("<p>first</p>"));
    assert_eq!(restored.metadata["footnotes"], first_footnotes);
    assert_eq!(
        NodeRevision::query()
            .filter(NodeRevision::is_content_revision() & NodeRevision::node_id.eq(node.id))
            .get()
            .await?
            .len(),
        3
    );

    Ok(())
}

#[laravel::test]
async fn a_single_node_save_is_blocked_by_another_users_document_lock(app: Application) -> laravel::Result<()> {
    let node_holder = User::factory().with_role(UserRole::Editor).create().await?;
    let document_holder = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let node_token = acquire_node_lock(&app, &node_holder, &node).await;
    let document_token = acquire_document_lock(&app, &document_holder, "book", book.id).await;
    let save_url = format!("{}/save", node_url("book", &book.slug, &node));

    app.post(&save_url)
        .acting_as(&node_holder)
        .json(json!({
            "content": { "html": "<p>blocked</p>" },
            "lock_token": node_token,
        }))
        .await
        .assert_status(423)
        .assert_json_path("locked_by", document_holder.id.to_string());

    app.delete(format!("/api/document-locks/book/{}", book.id))
        .acting_as(&document_holder)
        .json(json!({ "lock_token": document_token }))
        .await
        .assert_no_content();

    app.post(&save_url)
        .acting_as(&node_holder)
        .json(json!({
            "content": { "html": "<p>allowed</p>" },
            "lock_token": node_token,
        }))
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn a_full_save_is_blocked_by_another_users_node_lock(app: Application) -> laravel::Result<()> {
    let full_view_editor = User::factory().with_role(UserRole::Editor).create().await?;
    let node_editor = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let document_token = acquire_document_lock(&app, &full_view_editor, "book", book.id).await;
    let node_token = acquire_node_lock(&app, &node_editor, &node).await;
    let url = format!("/studio/book/{}/save", book.slug);

    app.post(&url)
        .acting_as(&full_view_editor)
        .json(json!({
            "content": { "html": "<p>blocked</p>" },
            "document_lock_token": document_token,
        }))
        .await
        .assert_status(423)
        .assert_json_path("locked_by", node_editor.id.to_string());
    assert_ne!(
        ContentNode::find(node.id)
            .await?
            .and_then(|node| node.content_html)
            .as_deref(),
        Some("<p>blocked</p>")
    );

    app.delete(format!("/api/studio/locks/{}", node.id))
        .acting_as(&node_editor)
        .json(json!({ "lock_token": node_token }))
        .await
        .assert_no_content();

    app.post(&url)
        .acting_as(&full_view_editor)
        .json(json!({
            "content": { "html": "<p>allowed</p>" },
            "document_lock_token": document_token,
        }))
        .await
        .assert_ok()
        .assert_json_path("updated_count", 1);

    Ok(())
}

#[laravel::test]
async fn a_full_save_rechecks_stale_hashes_inside_the_transaction(app: Application) -> laravel::Result<()> {
    use std::collections::HashMap;

    use app::actions::studio::editor::{SaveMode, StudioEntity};
    use app::actions::studio::full_save::{FullSaveFailure, FullSavePayload, save_full};

    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let document_token = acquire_document_lock(&app, &user, "book", book.id).await;

    let mut stale_children = node.clone();
    stale_children.content_hash = Some("old-hash".to_owned());
    let mut current = node.clone();
    update!(current {
        content_hash: Some("new-hash".to_owned()),
        content_html: Some("<p>changed elsewhere</p>".to_owned()),
    })
    .await?;

    let payload = FullSavePayload {
        html: Some("<p>overwrite</p>".to_owned()),
        document_lock_token: document_token,
        base_content_hashes: HashMap::from([(node.id.to_string(), Some("old-hash".to_owned()))]),
        save_mode: SaveMode::Autosave,
        ..FullSavePayload::default()
    };
    let result = save_full(&StudioEntity::Book(book.clone()), &[stale_children], payload, user.id).await;

    match result {
        Err(FullSaveFailure::Rejected {
            status,
            code,
            stale_nodes,
            ..
        }) => {
            assert_eq!(status, 409);
            assert_eq!(code, "stale_content");
            assert_eq!(stale_nodes, vec![node.id]);
        }
        _ => panic!("expected a stale_content rejection"),
    }
    assert_eq!(
        ContentNode::find(node.id)
            .await?
            .and_then(|node| node.content_html)
            .as_deref(),
        Some("<p>changed elsewhere</p>")
    );

    Ok(())
}

#[laravel::test]
async fn title_only_milestone_saves_are_versioned(app: Application) -> laravel::Result<()> {
    let user = User::factory().with_role(UserRole::Editor).create().await?;
    let book = Book::factory().create().await?;
    let node = ContentNode::factory()
        .for_entity(StudioEntityType::Book, book.id)
        .create()
        .await?;
    let token = acquire_node_lock(&app, &user, &node).await;
    let save_url = format!("{}/save", node_url("book", &book.slug, &node));

    app.post(&save_url)
        .acting_as(&user)
        .json(json!({
            "title": "العنوان الأول",
            "content": { "html": "<p>نص ثابت</p>" },
            "save_mode": "milestone",
            "lock_token": token,
        }))
        .await
        .assert_ok();
    app.post(&save_url)
        .acting_as(&user)
        .json(json!({
            "title": "العنوان الثاني",
            "save_mode": "milestone",
            "lock_token": token,
        }))
        .await
        .assert_ok();

    app.get(format!("{}/versions", node_url("book", &book.slug, &node)))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_json_path("contentVersionsCount", 2)
        .assert_json_path("contentVersions.0.title", "العنوان الثاني");

    Ok(())
}
