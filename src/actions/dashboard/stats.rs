use std::collections::{BTreeMap, HashMap};

use laravel::db::{self, col};
use serde::Serialize;
use serde_json::{Value, json};

use crate::models::{
    Activity, Audio, Author, Book, BookStatus, Category, Collection, Comment, Manuscript, ManuscriptStatus,
    MediaStatus, Publisher, Series, Tag, Topic, User, Video,
};

/// The book statuses that put an asset in the studio: every editorial status
/// except the terminal published one.
pub const STUDIO_BOOK_STATUSES: &[BookStatus] = &[
    BookStatus::Draft,
    BookStatus::Transcribed,
    BookStatus::Verified,
    BookStatus::Revised,
    BookStatus::Curriculum,
];

/// The manuscript statuses that put an asset in the studio.
pub const STUDIO_MANUSCRIPT_STATUSES: &[ManuscriptStatus] = &[
    ManuscriptStatus::Draft,
    ManuscriptStatus::Typeset,
    ManuscriptStatus::Collated,
    ManuscriptStatus::Edited,
];

/// The audio and video statuses that put an asset in the studio.
pub const STUDIO_MEDIA_STATUSES: &[MediaStatus] = &[
    MediaStatus::Draft,
    MediaStatus::Transcribed,
    MediaStatus::Verified,
    MediaStatus::Revised,
    MediaStatus::Curriculum,
];

/// The cockpit's flat KPI map, mirroring `DashboardStatsService::getStats`.
pub async fn stats() -> laravel::Result<BTreeMap<String, i64>> {
    let mut stats = BTreeMap::new();

    for (key, count) in [
        ("books", Book::query().filter(Book::is_visible()).count().await?),
        (
            "manuscripts",
            Manuscript::query().filter(Manuscript::is_visible()).count().await?,
        ),
        ("audios", Audio::query().filter(Audio::is_visible()).count().await?),
        ("videos", Video::query().filter(Video::is_visible()).count().await?),
        ("authors", Author::query().filter(Author::is_visible()).count().await?),
        (
            "publishers",
            Publisher::query().filter(Publisher::is_visible()).count().await?,
        ),
        (
            "categories",
            Category::query().filter(Category::is_visible()).count().await?,
        ),
        ("tags", Tag::query().count().await?),
        ("users", User::query().count().await?),
        (
            "collections",
            Collection::query().filter(Collection::is_visible()).count().await?,
        ),
        ("series", Series::query().filter(Series::is_visible()).count().await?),
        ("topics", Topic::query().filter(Topic::is_visible()).count().await?),
        (
            "comments",
            Comment::query().filter(Comment::is_visible()).count().await?,
        ),
        ("activities", Activity::query().count().await?),
        (
            "versions",
            db::table("versions")
                .filter(col("deleted_at").is_null())
                .count()
                .await?,
        ),
    ] {
        stats.insert(key.to_owned(), count as i64);
    }

    let deletions = Book::query().filter(Book::deleted_at.is_not_null()).count().await?
        + Manuscript::query()
            .filter(Manuscript::deleted_at.is_not_null())
            .count()
            .await?
        + Audio::query().filter(Audio::deleted_at.is_not_null()).count().await?
        + Video::query().filter(Video::deleted_at.is_not_null()).count().await?
        + Author::query().filter(Author::deleted_at.is_not_null()).count().await?;
    stats.insert("deletions".to_owned(), deletions as i64);

    let book_statuses = status_values(&BookStatus::ALL);
    stats.extend(status_entries(
        "books",
        &book_statuses,
        &status_totals::<BookStatus>("books").await?,
    ));

    let manuscript_statuses = status_values(&ManuscriptStatus::ALL);
    stats.extend(status_entries(
        "manuscripts",
        &manuscript_statuses,
        &status_totals::<ManuscriptStatus>("manuscripts").await?,
    ));

    let media_statuses = status_values(&MediaStatus::ALL);
    stats.extend(status_entries(
        "audios",
        &media_statuses,
        &status_totals::<MediaStatus>("audios").await?,
    ));
    stats.extend(status_entries(
        "videos",
        &media_statuses,
        &status_totals::<MediaStatus>("videos").await?,
    ));

    stats.insert(
        "studio_books".to_owned(),
        Book::query()
            .filter(Book::is_visible() & Book::status.is_in(STUDIO_BOOK_STATUSES))
            .count()
            .await? as i64,
    );
    stats.insert(
        "studio_manuscripts".to_owned(),
        Manuscript::query()
            .filter(Manuscript::is_visible() & Manuscript::status.is_in(STUDIO_MANUSCRIPT_STATUSES))
            .count()
            .await? as i64,
    );
    stats.insert(
        "studio_audios".to_owned(),
        Audio::query()
            .filter(Audio::is_visible() & Audio::status.is_in(STUDIO_MEDIA_STATUSES))
            .count()
            .await? as i64,
    );
    stats.insert(
        "studio_videos".to_owned(),
        Video::query()
            .filter(Video::is_visible() & Video::status.is_in(STUDIO_MEDIA_STATUSES))
            .count()
            .await? as i64,
    );

    stats.insert(
        "funnel_drafts".to_owned(),
        Book::query()
            .filter(Book::is_visible() & Book::status.eq(BookStatus::Draft))
            .count()
            .await? as i64,
    );
    stats.insert(
        "funnel_reviewed".to_owned(),
        Book::query()
            .filter(Book::is_visible() & Book::status.is_in([BookStatus::Transcribed, BookStatus::Verified]))
            .count()
            .await? as i64,
    );
    stats.insert(
        "funnel_scholarly".to_owned(),
        Book::query()
            .filter(
                Book::is_visible()
                    & Book::status.is_in([BookStatus::Revised, BookStatus::Curriculum, BookStatus::Scholarly]),
            )
            .count()
            .await? as i64,
    );
    stats.insert(
        "funnel_published".to_owned(),
        Book::query()
            .filter(Book::is_visible() & Book::status.eq(BookStatus::Published))
            .count()
            .await? as i64,
    );

    Ok(stats)
}

/// The unified status contract: label, color, group and editorial weight per status.
pub fn status_meta() -> Value {
    json!({
        "draft": { "label": "مسودة 🔴", "color": "#f59e0b", "group": "draft", "weight": 0 },
        "transcribed": { "label": "مفرغ ✍️", "color": "#8b5cf6", "group": "progress", "weight": 10 },
        "verified": { "label": "مطابق 🔍", "color": "#06b6d4", "group": "progress", "weight": 20 },
        "revised": { "label": "معدل ✏️", "color": "#3b82f6", "group": "progress", "weight": 30 },
        "curriculum": { "label": "منهج 🎓", "color": "#ec4899", "group": "progress", "weight": 40 },
        "scholarly": { "label": "محكّم 🏅", "color": "#a855f7", "group": "published", "weight": 50 },
        "published": { "label": "منشور 🌐", "color": "#10b981", "group": "published", "weight": 100 },
        "typeset": { "label": "مصفوف 🖨️", "color": "#06b6d4", "group": "progress", "weight": 20 },
        "collated": { "label": "مقابل 📋", "color": "#3b82f6", "group": "progress", "weight": 30 },
        "edited": { "label": "محقق 🔬", "color": "#a855f7", "group": "progress", "weight": 40 }
    })
}

/// The statuses each asset type may hold, mirroring `ContentStatus::assetStatuses`.
pub fn asset_statuses() -> Value {
    json!({
        "books": status_values(&BookStatus::ALL),
        "manuscripts": status_values(&ManuscriptStatus::ALL),
        "audios": status_values(&MediaStatus::ALL),
        "videos": status_values(&MediaStatus::ALL),
    })
}

/// The stored value of a status enum, such as `transcribed`.
pub fn status_value(status: &impl Serialize) -> String {
    serde_json::to_value(status)
        .ok()
        .and_then(|value| value.as_str().map(str::to_owned))
        .unwrap_or_default()
}

/// The stored values of every status in `statuses`.
pub fn status_values<T: Serialize>(statuses: &[T]) -> Vec<String> {
    statuses.iter().map(status_value).collect()
}

/// Count every row of `table` per status value, skipping soft-deleted rows.
async fn status_totals<T>(table: &str) -> laravel::Result<HashMap<String, i64>>
where
    T: db::Decode + Serialize + Send + 'static,
{
    let rows: Vec<(T, i64)> = db::table(table)
        .filter(col("deleted_at").is_null())
        .select(("status", col("*").count().alias("count")))
        .group_by(["status"])
        .get()
        .await?;

    Ok(rows
        .into_iter()
        .map(|(status, count)| (status_value(&status), count))
        .collect())
}

/// One `{asset}_{status} => count` entry for every status of the asset, zero included.
fn status_entries(asset: &str, statuses: &[String], totals: &HashMap<String, i64>) -> Vec<(String, i64)> {
    statuses
        .iter()
        .map(|status| (format!("{asset}_{status}"), totals.get(status).copied().unwrap_or(0)))
        .collect()
}
