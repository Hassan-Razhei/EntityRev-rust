use app::actions::system::commands::SystemCommand;
use app::models::{
    Activity, Audio, Book, Category, Comment, ContentNode, Deletion, Language, Manuscript, Note, Publisher, Series,
    Tag, Topic, User, UserRole, Version, Video,
};
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_db_seed_command_populates_the_archive_once(_app: Application) -> laravel::Result<()> {
    let output = SystemCommand::DbSeed.run().await?;
    assert_eq!(output.command, "db:seed");
    assert_eq!(output.output, "تم بذر قاعدة البيانات بنجاح.");

    let first = counts().await?;
    assert_eq!(first.users, 14);
    assert_eq!(first.languages, 15);
    assert_eq!(first.categories, 12);
    assert_eq!(first.topics, 11);
    assert_eq!(first.tags, 15);
    assert_eq!(first.series, 4);
    assert_eq!(first.books, 8);
    assert_eq!(first.manuscripts, 6);
    assert_eq!(first.audios, 6);
    assert_eq!(first.videos, 5);
    assert_eq!(first.publishers, 4);
    assert_eq!(first.versions, 8);
    assert_eq!(first.content_nodes, 15);
    assert_eq!(first.comments, 5);
    assert_eq!(first.notes, 5);
    assert_eq!(first.activities, 6);
    assert_eq!(first.deletions, 2);

    let admin = User::query()
        .filter(User::email.eq("admin@admin.com"))
        .first_or_fail()
        .await?;
    assert_eq!(admin.role, UserRole::SuperAdmin);

    let editor = User::query()
        .filter(User::email.eq("editor@entityrev.test"))
        .first_or_fail()
        .await?;
    assert_eq!(
        ContentNode::query()
            .filter(ContentNode::last_editor_id.is_null())
            .count()
            .await?,
        0
    );
    let itqan_node = ContentNode::query()
        .filter(ContentNode::slug.eq("itqan-intro"))
        .first_or_fail()
        .await?;
    assert_eq!(itqan_node.last_editor_id, Some(editor.id));

    let manuscript = Manuscript::query()
        .filter(Manuscript::slug.eq("sahih-bukhari-manuscript"))
        .first_or_fail()
        .await?;
    assert_eq!(manuscript.code.as_deref(), Some("MS-BUKHARI-01"));
    assert_eq!(
        manuscript.original_title.as_deref(),
        Some("الجامع الصحيح المسند من حديث رسول الله ﷺ")
    );
    assert_eq!(manuscript.catalog_number.as_deref(), Some("MS-124"));
    assert_eq!(manuscript.parts.as_deref(), Some("4"));
    assert_eq!(
        manuscript
            .width_cm
            .map(|value| value.normalized().to_string())
            .as_deref(),
        Some("28")
    );
    assert_eq!(
        manuscript
            .height_cm
            .map(|value| value.normalized().to_string())
            .as_deref(),
        Some("20")
    );
    assert_eq!(manuscript.physical_condition.as_deref(), Some("جيدة جداً"));
    assert_eq!(manuscript.script_type.as_deref(), Some("نسخ"));
    assert_eq!(manuscript.lines_per_page, Some(25));
    assert_eq!(manuscript.copy_date.as_deref(), Some("812 هـ"));
    assert!(manuscript.description.is_some());
    assert!(manuscript.notes.is_some());

    let audio = Audio::query()
        .filter(Audio::slug.eq("audio-grammar-intro"))
        .first_or_fail()
        .await?;
    assert_eq!(audio.code.as_deref(), Some("AU-GRAMMAR-01"));
    assert_eq!(audio.speaker.as_deref(), Some("الأستاذة فاطمة الزهراء"));
    assert_eq!(audio.duration_ms, 2_400_000);
    assert_eq!(audio.format, "wav");
    assert_eq!(audio.bitrate, Some(320));
    assert_eq!(audio.sample_rate, Some(48_000));
    assert_eq!(audio.file_size_bytes, 96_000_000);
    assert!(audio.description.is_some());

    let video = Video::query()
        .filter(Video::slug.eq("video-usul-tafsir"))
        .first_or_fail()
        .await?;
    assert_eq!(video.code.as_deref(), Some("VD-USUL-01"));
    assert_eq!(video.duration_ms, 4_500_000);
    assert_eq!(video.format, "mp4");
    assert_eq!(video.bitrate, Some(3_000));
    assert_eq!(video.file_size_bytes, 1_800_000_000);
    assert!(video.description.is_some());

    let book = Book::query()
        .filter(Book::slug.eq("sahih-al-bukhari"))
        .first_or_fail()
        .await?;
    let publisher = Publisher::query()
        .filter(Publisher::slug.eq("risala-publishers"))
        .first_or_fail()
        .await?;
    let version = Version::query()
        .filter(Version::versionable_id.eq(book.id))
        .first_or_fail()
        .await?;
    assert_eq!(version.title.as_deref(), Some("الجامع الصحيح - طبعة مؤسسة الرسالة"));
    assert_eq!(version.format, "pdf");
    assert_eq!(version.file_size_bytes, 26_738_688);
    assert_eq!(version.edition_number, 3);
    assert_eq!(version.publisher_id, Some(publisher.id));

    SystemCommand::DbSeed.run().await?;
    assert_eq!(counts().await?, first);

    Ok(())
}

#[derive(Debug, PartialEq, Eq)]
struct Counts {
    users: u64,
    languages: u64,
    categories: u64,
    topics: u64,
    tags: u64,
    series: u64,
    books: u64,
    manuscripts: u64,
    audios: u64,
    videos: u64,
    publishers: u64,
    versions: u64,
    content_nodes: u64,
    comments: u64,
    notes: u64,
    activities: u64,
    deletions: u64,
}

async fn counts() -> laravel::Result<Counts> {
    Ok(Counts {
        users: User::query().count().await?,
        languages: Language::query().count().await?,
        categories: Category::query().count().await?,
        topics: Topic::query().count().await?,
        tags: Tag::query().count().await?,
        series: Series::query().count().await?,
        books: Book::query().count().await?,
        manuscripts: Manuscript::query().count().await?,
        audios: Audio::query().count().await?,
        videos: Video::query().count().await?,
        publishers: Publisher::query().count().await?,
        versions: Version::query().count().await?,
        content_nodes: ContentNode::query().count().await?,
        comments: Comment::query().count().await?,
        notes: Note::query().count().await?,
        activities: Activity::query().count().await?,
        deletions: Deletion::query().count().await?,
    })
}
