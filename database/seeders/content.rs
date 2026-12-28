use laravel::db::seeder;
use laravel::model::{create, update};
use laravel::str::Uuid;

use crate::models::{
    Audio, Book, ContentNode, ContentNodeKind, Manuscript, NodeRevision, StudioEntityType, User, Video,
};

/// The fields of one content node that the demo tree varies.
struct NodeSeed<'a> {
    kind: ContentNodeKind,
    title: &'a str,
    slug: &'a str,
    order: i32,
    html: &'a str,
    text: &'a str,
    start_ms: Option<i64>,
    end_ms: Option<i64>,
    folio_number: Option<i32>,
    folio_side: Option<&'a str>,
    page_number: Option<i32>,
}

impl<'a> NodeSeed<'a> {
    fn text(kind: ContentNodeKind, title: &'a str, slug: &'a str, order: i32, html: &'a str, text: &'a str) -> Self {
        Self {
            kind,
            title,
            slug,
            order,
            html,
            text,
            start_ms: None,
            end_ms: None,
            folio_number: None,
            folio_side: None,
            page_number: None,
        }
    }

    fn timed(
        title: &'a str,
        slug: &'a str,
        order: i32,
        html: &'a str,
        text: &'a str,
        start_ms: i64,
        end_ms: i64,
    ) -> Self {
        Self {
            kind: ContentNodeKind::Segment,
            title,
            slug,
            order,
            html,
            text,
            start_ms: Some(start_ms),
            end_ms: Some(end_ms),
            folio_number: None,
            folio_side: None,
            page_number: None,
        }
    }

    fn folio(number: i32, side: &'a str, title: &'a str, slug: &'a str, order: i32, text: &'a str) -> Self {
        Self {
            kind: ContentNodeKind::Folio,
            title,
            slug,
            order,
            html: text,
            text,
            start_ms: None,
            end_ms: None,
            folio_number: Some(number),
            folio_side: Some(side),
            page_number: None,
        }
    }
}

/// Seed a content tree for one book, manuscript, audio, and video, with a first revision.
///
/// Nodes are matched by their entity and slug, and a revision is written only when the node has
/// none, so the seeder can run again without duplicating the tree.
#[seeder]
pub async fn content() -> laravel::Result<()> {
    super::library().await?;

    let book = Book::query()
        .filter(Book::slug.eq("sahih-al-bukhari"))
        .first_or_fail()
        .await?;
    let volume = node(
        StudioEntityType::Book,
        book.id,
        None,
        &NodeSeed::text(
            ContentNodeKind::Volume,
            "المجلد الأول",
            "volume-1",
            1,
            "<h2>المجلد الأول</h2>",
            "المجلد الأول من الجامع الصحيح",
        ),
    )
    .await?;
    let iman = node(
        StudioEntityType::Book,
        book.id,
        Some(&volume),
        &NodeSeed::text(
            ContentNodeKind::Bab,
            "كتاب الإيمان",
            "kitab-al-iman",
            1,
            "<h3>كتاب الإيمان</h3>",
            "كتاب الإيمان من الجامع الصحيح",
        ),
    )
    .await?;
    let five = node(
        StudioEntityType::Book,
        book.id,
        Some(&iman),
        &NodeSeed::text(
            ContentNodeKind::Chapter,
            "باب بُني الإسلام على خمس",
            "bab-islam-five",
            1,
            "<p>قال رسول الله ﷺ: بُني الإسلام على خمس...</p>",
            "قال رسول الله ﷺ: بُني الإسلام على خمس: شهادة أن لا إله إلا الله وأن محمدًا رسول الله، وإقام الصلاة، وإيتاء الزكاة، والحج، وصوم رمضان.",
        ),
    )
    .await?;
    let word_deed = node(
        StudioEntityType::Book,
        book.id,
        Some(&iman),
        &NodeSeed::text(
            ContentNodeKind::Chapter,
            "باب الإيمان قول وعمل",
            "bab-iman-word-deed",
            2,
            "<p>الإيمان قول وعمل، يزيد وينقص...</p>",
            "الإيمان قول وعمل، يزيد وينقص، وهو اعتقاد القلب وقول اللسان وعمل الجوارح.",
        ),
    )
    .await?;
    revision(&five).await?;
    revision(&word_deed).await?;

    let manuscript = Manuscript::query()
        .filter(Manuscript::slug.eq("sahih-bukhari-manuscript"))
        .first_or_fail()
        .await?;
    let folio_a = node(
        StudioEntityType::Manuscript,
        manuscript.id,
        None,
        &NodeSeed::folio(
            1,
            "a",
            "الورقة ١أ",
            "folio-1a",
            1,
            "بسم الله الرحمن الرحيم، كتاب الإيمان، الورقة الأولى وجه.",
        ),
    )
    .await?;
    let folio_b = node(
        StudioEntityType::Manuscript,
        manuscript.id,
        None,
        &NodeSeed::folio(
            1,
            "b",
            "الورقة ١ب",
            "folio-1b",
            2,
            "ظهر الورقة الأولى، وفيه تتمة الحديث وسماع بخط الناسخ.",
        ),
    )
    .await?;
    node(
        StudioEntityType::Manuscript,
        manuscript.id,
        Some(&folio_b),
        &NodeSeed::text(
            ContentNodeKind::Page,
            "الصفحة ٢",
            "page-2",
            1,
            "<p>الصفحة الثانية من المخطوط.</p>",
            "الصفحة الثانية من المخطوط، وفيها تعليقات هامشية.",
        ),
    )
    .await?;
    revision(&folio_a).await?;

    let audio = Audio::query()
        .filter(Audio::slug.eq("audio-tafsir-fatiha"))
        .first_or_fail()
        .await?;
    node(
        StudioEntityType::Audio,
        audio.id,
        None,
        &NodeSeed::timed(
            "المقدمة",
            "segment-intro",
            1,
            "<p>مقدمة الدرس.</p>",
            "مقدمة الدرس والتعريف بالسلسلة.",
            0,
            120_000,
        ),
    )
    .await?;
    node(
        StudioEntityType::Audio,
        audio.id,
        None,
        &NodeSeed::timed(
            "تفسير الاستعاذة",
            "segment-istiadha",
            2,
            "<p>تفسير الاستعاذة.</p>",
            "تفسير الاستعاذة ومعانيها.",
            120_000,
            600_000,
        ),
    )
    .await?;
    node(
        StudioEntityType::Audio,
        audio.id,
        None,
        &NodeSeed::timed(
            "تفسير البسملة",
            "segment-basmala",
            3,
            "<p>تفسير البسملة.</p>",
            "تفسير البسملة وأقوال المفسرين فيها.",
            600_000,
            1_500_000,
        ),
    )
    .await?;

    let video = Video::query()
        .filter(Video::slug.eq("video-usul-tafsir"))
        .first_or_fail()
        .await?;
    node(
        StudioEntityType::Video,
        video.id,
        None,
        &NodeSeed::timed(
            "افتتاح المحاضرة",
            "scene-opening",
            1,
            "<p>افتتاح المحاضرة.</p>",
            "افتتاح المحاضرة والتعريف بالموضوع.",
            0,
            180_000,
        ),
    )
    .await?;
    node(
        StudioEntityType::Video,
        video.id,
        None,
        &NodeSeed::timed(
            "مصادر التفسير",
            "scene-sources",
            2,
            "<p>مصادر التفسير.</p>",
            "عرض لمصادر التفسير بالمأثور والرأي.",
            180_000,
            900_000,
        ),
    )
    .await?;
    node(
        StudioEntityType::Video,
        video.id,
        None,
        &NodeSeed::timed(
            "أسئلة الحضور",
            "segment-questions",
            3,
            "<p>أسئلة الحضور.</p>",
            "مداخلات وأسئلة من الحضور.",
            900_000,
            1_200_000,
        ),
    )
    .await?;

    let itqan = Book::query().filter(Book::slug.eq("al-itqan")).first_or_fail().await?;
    node(
        StudioEntityType::Book,
        itqan.id,
        None,
        &NodeSeed::text(
            ContentNodeKind::Chapter,
            "مقدمة في علوم القرآن",
            "itqan-intro",
            1,
            "<p>مقدمة في علوم القرآن وأنواعه.</p>",
            "مقدمة في علوم القرآن وبيان أنواعه وفوائده.",
        ),
    )
    .await?;

    let alfiyya = Book::query()
        .filter(Book::slug.eq("alfiyyat-ibn-malik"))
        .first_or_fail()
        .await?;
    node(
        StudioEntityType::Book,
        alfiyya.id,
        None,
        &NodeSeed::text(
            ContentNodeKind::Chapter,
            "مقدمة الألفية",
            "alfiyya-intro",
            1,
            "<p>مقدمة في النحو والصرف.</p>",
            "مقدمة في النحو والصرف وقراءة أول أبيات الألفية.",
        ),
    )
    .await?;

    Ok(())
}

async fn node(
    entity_type: StudioEntityType,
    entity_id: Uuid,
    parent: Option<&ContentNode>,
    seed: &NodeSeed<'_>,
) -> laravel::Result<ContentNode> {
    let editor_id = User::query()
        .filter(User::email.eq("editor@entityrev.test"))
        .first_or_fail()
        .await?
        .id;

    let node = ContentNode::first_or_create(
        ContentNode::entity_id.eq(entity_id) & ContentNode::slug.eq(seed.slug),
        create!(ContentNode::factory() {
            entity_type,
            entity_id,
            parent_id: parent.map(|parent| parent.id),
            node_type: seed.kind,
            title: seed.title,
            slug: seed.slug,
            order: seed.order,
            content_html: Some(seed.html.to_owned()),
            plain_text: Some(seed.text.to_owned()),
            word_count: seed.text.split_whitespace().count() as i32,
            char_count: seed.text.chars().count() as i32,
            start_ms: seed.start_ms,
            end_ms: seed.end_ms,
            folio_number: seed.folio_number,
            folio_side: seed.folio_side.map(str::to_owned),
            page_number: seed.page_number,
            last_editor_id: Some(editor_id),
        }),
    )
    .await?;

    if node.last_editor_id == Some(editor_id) {
        return Ok(node);
    }

    let mut node = node;
    update!(node {
        last_editor_id: Some(editor_id)
    })
    .await?;

    Ok(node)
}

async fn revision(node: &ContentNode) -> laravel::Result<()> {
    if NodeRevision::query()
        .filter(NodeRevision::node_id.eq(node.id))
        .exists()
        .await?
    {
        return Ok(());
    }

    create!(NodeRevision::factory().for_node(node) {
        node_type: NodeRevision::CONTENT_NODE_TYPE,
        title: node.title.as_str(),
        content_hash: node.slug.chars().take(64).collect::<String>(),
        content_html: node.content_html.clone(),
        plain_text: node.plain_text.clone(),
        change_summary: Some("النسخة الأولى من التفريغ".to_owned()),
    })
    .await?;

    Ok(())
}
