use laravel::db::seeder;
use laravel::model::create;

use crate::models::{Category, Series, Tag, Topic};

/// Seed the archive's classification trees, free tags, and work series.
///
/// Every row is matched by its unique slug (or title), so the seeder is safe to run again.
#[seeder]
pub async fn taxonomy() -> laravel::Result<()> {
    let quran = category("علوم القرآن", "quran-sciences", None, "book-open", "#0f766e").await?;
    category("التفسير", "tafsir", Some(&quran), "scroll-text", "#0d9488").await?;
    category("القراءات", "qiraat", Some(&quran), "mic", "#14b8a6").await?;

    let hadith = category("الحديث النبوي", "hadith", None, "library", "#b45309").await?;
    category(
        "الصحيح والسنن",
        "hadith-collections",
        Some(&hadith),
        "book-marked",
        "#d97706",
    )
    .await?;
    category(
        "مصطلح الحديث",
        "hadith-terminology",
        Some(&hadith),
        "list-checks",
        "#f59e0b",
    )
    .await?;

    let language = category("اللغة العربية", "arabic-language", None, "pen-tool", "#1d4ed8").await?;
    category("النحو والصرف", "grammar", Some(&language), "spell-check", "#2563eb").await?;
    category("البلاغة والأدب", "rhetoric", Some(&language), "feather", "#3b82f6").await?;

    category("الفقه وأصوله", "fiqh", None, "scale", "#7e22ce").await?;
    category("التاريخ والتراجم", "history", None, "landmark", "#a16207").await?;
    category("التصوف والسلوك", "sufism", None, "heart", "#be123c").await?;

    let sharia = topic("العلوم الشرعية", "sharia-sciences", None).await?;
    topic("التفسير", "tafsir-topic", Some(&sharia)).await?;
    topic("الحديث", "hadith-topic", Some(&sharia)).await?;
    topic("الفقه", "fiqh-topic", Some(&sharia)).await?;
    topic("العقيدة", "aqeedah-topic", Some(&sharia)).await?;

    let linguistics = topic("العلوم اللغوية", "linguistic-sciences", None).await?;
    topic("النحو", "grammar-topic", Some(&linguistics)).await?;
    topic("البلاغة", "rhetoric-topic", Some(&linguistics)).await?;

    topic("التاريخ والتراجم", "history-topic", None).await?;
    topic("المخطوطات", "manuscripts-topic", None).await?;
    topic("التحقيق", "editing-topic", None).await?;

    for (name, slug, tag_type) in [
        ("تفسير", "tafsir-tag", "topic"),
        ("حديث", "hadith-tag", "topic"),
        ("فقه", "fiqh-tag", "topic"),
        ("نحو", "grammar-tag", "topic"),
        ("بلاغة", "rhetoric-tag", "topic"),
        ("تاريخ", "history-tag", "topic"),
        ("أصول", "usul-tag", "topic"),
        ("مخطوط", "manuscript-tag", "format"),
        ("مطبوع", "print-tag", "format"),
        ("صوتي", "audio-tag", "format"),
        ("مرئي", "video-tag", "format"),
        ("تحقيق", "editing-tag", "workflow"),
        ("فهرسة", "cataloging-tag", "workflow"),
        ("دروس", "lessons-tag", "event"),
        ("خطبة", "khutbah-tag", "event"),
    ] {
        tag(name, slug, tag_type).await?;
    }

    series(
        "دروس في التفسير",
        "tafsir-lessons",
        "سلسلة محاضرات في تفسير القرآن الكريم",
    )
    .await?;
    series("شرح صحيح البخاري", "bukhari-commentary", "مجالس في شرح صحيح البخاري").await?;
    series("مجالس النحو", "grammar-sessions", "دروس تطبيقية في النحو العربي").await?;
    series(
        "أعلام المذهب الحنفي",
        "hanafi-scholars",
        "تراجم لطبقات فقهاء المذهب الحنفي",
    )
    .await?;

    Ok(())
}

async fn category(
    name: &str,
    slug: &str,
    parent: Option<&Category>,
    icon: &str,
    color: &str,
) -> laravel::Result<Category> {
    Category::first_or_create(
        Category::slug.eq(slug),
        create!(Category::factory() {
            name,
            slug,
            parent_id: parent.map(|parent| parent.id),
            icon: Some(icon.to_owned()),
            color: Some(color.to_owned()),
        }),
    )
    .await
}

async fn topic(name: &str, slug: &str, parent: Option<&Topic>) -> laravel::Result<Topic> {
    Topic::first_or_create(
        Topic::slug.eq(slug),
        create!(Topic::factory() {
            name,
            slug,
            parent_id: parent.map(|parent| parent.id),
        }),
    )
    .await
}

async fn tag(name: &str, slug: &str, tag_type: &str) -> laravel::Result<Tag> {
    Tag::first_or_create(
        Tag::slug.eq(slug),
        create!(Tag::factory().of_type(tag_type) {
            name,
            slug,
        }),
    )
    .await
}

async fn series(title: &str, slug: &str, description: &str) -> laravel::Result<Series> {
    Series::first_or_create(
        Series::title.eq(title),
        create!(Series::factory() {
            title,
            slug: Some(slug.to_owned()),
            description: Some(description.to_owned()),
        }),
    )
    .await
}
