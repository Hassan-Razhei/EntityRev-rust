use laravel::db::seeder;
use laravel::model::create;

use crate::models::{Activity, Book, Comment, CommentStatus, Deletion, Note, NoteHighlightColor, User};

/// Seed the demo interactions: comments and their replies, research notes, audit activities, and
/// archived deletions for the library works.
///
/// Every record is looked up by its stable content or entity before inserting, so the seeder can
/// run again without duplicating rows.
#[seeder]
pub async fn interactions() -> laravel::Result<()> {
    super::users().await?;
    super::library().await?;

    let admin = user("admin@admin.com").await?;
    let editor = user("editor@entityrev.test").await?;
    let researcher = user("researcher@entityrev.test").await?;
    let reviewer = user("academic_reviewer@entityrev.test").await?;
    let subscriber = user("subscriber@entityrev.test").await?;

    let bukhari = book("sahih-al-bukhari").await?;
    let tafsir = book("jami-al-bayan").await?;
    let bidaya = book("al-bidaya-wa-al-nihaya").await?;

    let question = comment(
        &researcher,
        &bukhari,
        "جزاكم الله خيرًا على هذه النسخة المحققة، هل وقفتم على أصلها الخطي؟",
        CommentStatus::Approved,
        None,
    )
    .await?;
    comment(
        &reviewer,
        &bukhari,
        "نعم، الأصل في مكتبة الملك عبد العزيز، وقد أثبتنا الفروق في الحاشية.",
        CommentStatus::Approved,
        Some(&question),
    )
    .await?;
    comment(
        &subscriber,
        &tafsir,
        "أرجو مراجعة إحالة الصفحة ٤٢، يبدو أنها إلى الجزء الثاني.",
        CommentStatus::Pending,
        None,
    )
    .await?;
    comment(
        &editor,
        &bidaya,
        "الملف المرفق لا يطابق وصف الطبعة، يرجى التحقق قبل النشر.",
        CommentStatus::Flagged,
        None,
    )
    .await?;
    comment(
        &subscriber,
        &tafsir,
        "شكرًا على الجهد، استفدت كثيرًا من المقدمة.",
        CommentStatus::Approved,
        None,
    )
    .await?;

    note(
        &researcher,
        &bukhari,
        "قارن هذا الموضع بنسخة دار المعارف، ص ١٢.",
        true,
        NoteHighlightColor::Yellow,
        Some("بُني الإسلام على خمس"),
    )
    .await?;
    note(
        &reviewer,
        &bukhari,
        "إسناده صحيح على شرط الشيخين.",
        false,
        NoteHighlightColor::Green,
        Some("الإيمان قول وعمل"),
    )
    .await?;
    note(
        &subscriber,
        &tafsir,
        "فائدة: الطبري يرجح قول ابن عباس هنا.",
        false,
        NoteHighlightColor::Blue,
        None,
    )
    .await?;
    note(
        &editor,
        &bidaya,
        "تحتاج هذه السنة إلى مقابلة مع تاريخ الطبري.",
        true,
        NoteHighlightColor::Orange,
        None,
    )
    .await?;
    note(
        &researcher,
        &tafsir,
        "مراجعة تخريج الأثر في الحاشية.",
        true,
        NoteHighlightColor::Pink,
        None,
    )
    .await?;

    activity(&admin, &bukhari, "created", "إضافة الكتاب إلى الأرشيف.").await?;
    activity(&editor, &bukhari, "updated", "تحديث بيانات الطبعة والوصف.").await?;
    activity(&reviewer, &tafsir, "verified", "اعتماد تحقيق الجزء الأول.").await?;
    activity(&admin, &bidaya, "published", "نشر العمل بعد المراجعة النهائية.").await?;
    activity(&editor, &bukhari, "transcribed", "إتمام تفريغ كتاب الإيمان.").await?;
    activity(&reviewer, &bidaya, "reviewed", "مراجعة التراجم والحواشي.").await?;

    deletion(&admin, &bidaya, "دمج نسخة مكررة من الكتاب في السجل الأصلي.").await?;
    deletion(&editor, &tafsir, "حذف إدخال تجريبي غير مكتمل البيانات.").await?;

    Ok(())
}

async fn user(email: &str) -> laravel::Result<User> {
    User::query().filter(User::email.eq(email)).first_or_fail().await
}

async fn book(slug: &str) -> laravel::Result<Book> {
    Book::query().filter(Book::slug.eq(slug)).first_or_fail().await
}

async fn comment(
    user: &User,
    book: &Book,
    content: &str,
    status: CommentStatus,
    parent: Option<&Comment>,
) -> laravel::Result<Comment> {
    if let Some(existing) = Comment::query()
        .filter(Comment::user_id.eq(user.id) & Comment::entity_id.eq(book.id) & Comment::content.eq(content))
        .first()
        .await?
    {
        return Ok(existing);
    }

    create!(Comment::factory().written_by(user).on_book(book) {
        content,
        status,
        parent_id: parent.map(|parent| parent.id),
    })
    .await
}

async fn note(
    user: &User,
    book: &Book,
    content: &str,
    is_private: bool,
    color: NoteHighlightColor,
    highlight: Option<&str>,
) -> laravel::Result<()> {
    let exists = Note::query()
        .filter(Note::user_id.eq(user.id) & Note::entity_id.eq(book.id) & Note::content.eq(content))
        .exists()
        .await?;
    if exists {
        return Ok(());
    }

    create!(Note::factory().written_by(user).on_book(book) {
        content,
        is_private,
        highlight_color: color,
        highlight_text: highlight.map(str::to_owned),
    })
    .await?;

    Ok(())
}

async fn activity(user: &User, book: &Book, activity_type: &str, description: &str) -> laravel::Result<()> {
    let exists = Activity::query()
        .filter(Activity::entity_id.eq(book.id) & Activity::activity_type.eq(activity_type))
        .exists()
        .await?;
    if exists {
        return Ok(());
    }

    create!(Activity::factory().by(user).on_book(book) {
        activity_type,
        description: Some(description.to_owned()),
    })
    .await?;

    Ok(())
}

async fn deletion(user: &User, book: &Book, reason: &str) -> laravel::Result<()> {
    let exists = Deletion::query()
        .filter(Deletion::entity_id.eq(book.id))
        .exists()
        .await?;
    if exists {
        return Ok(());
    }

    create!(Deletion::factory().by(user).on_book(book) {
        reason: Some(reason.to_owned()),
        snapshot_data: serde_json::json!({
            "title": book.title,
            "slug": book.slug,
            "seeded": true,
        }),
    })
    .await?;

    Ok(())
}
