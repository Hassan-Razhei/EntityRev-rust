use std::collections::{BTreeMap, HashMap, HashSet};

use laravel::db::{self, col};
use laravel::numeric::Decimal;
use laravel::pagination::Paginator;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::Value;

use crate::models::{
    Activity, Audio, Author, Book, BookStatus, Category, Collection, ContentNode, Manuscript, ManuscriptStatus,
    MediaStatus, Publisher, Series, Tag, Topic, User, Video,
};

use super::stats;

/// The shared query parameters of every asset list, mirroring the PHP cockpit.
///
/// One query string drives all lists at once: `page` and `per_page` paginate each
/// asset, `status` filters each asset that has the status, `search` matches each
/// asset's own searchable columns, `sort`/`direction` order each list, and
/// `category` narrows the four content assets.
#[laravel::query]
pub struct CockpitFilters {
    #[default = 1]
    #[validate(min_value(1))]
    pub page: u32,
    #[default = 25]
    #[validate(min_value(1))]
    pub per_page: u32,
    pub status: Option<String>,
    pub search: Option<String>,
    pub sort: Option<String>,
    pub direction: Option<String>,
    pub category: Option<String>,
}

impl CockpitFilters {
    fn page_number(&self) -> u64 {
        u64::from(self.page.max(1))
    }

    fn page_size(&self) -> u64 {
        u64::from(self.per_page.clamp(1, 100))
    }

    fn search(&self) -> Option<&str> {
        self.search
            .as_deref()
            .map(str::trim)
            .filter(|search| !search.is_empty())
    }

    fn category_id(&self) -> Option<Uuid> {
        self.category
            .as_deref()
            .and_then(|category| Uuid::parse_str(category).ok())
    }

    fn sort_direction(&self, default: &'static str) -> &'static str {
        match self.direction.as_deref() {
            Some("asc") => "asc",
            Some("desc") => "desc",
            _ => default,
        }
    }
}

/// Every prop the AdminDashboard cockpit page receives.
#[derive(Serialize)]
pub struct Cockpit {
    pub stats: BTreeMap<String, i64>,
    #[serde(rename = "statusMeta")]
    pub status_meta: Value,
    #[serde(rename = "assetStatuses")]
    pub asset_statuses: Value,
    #[serde(rename = "recentActivities")]
    pub recent_activities: Vec<RecentActivity>,
    #[serde(rename = "recentUsers")]
    pub recent_users: Vec<RecentUser>,
    pub books: AssetPage<BookRow>,
    pub manuscripts: AssetPage<ManuscriptRow>,
    pub audios: AssetPage<AudioRow>,
    pub videos: AssetPage<VideoRow>,
    pub authors: AssetPage<AuthorRow>,
    pub publishers: AssetPage<PublisherRow>,
    pub deletions: Vec<DeletedRow>,
    pub categories: Vec<CategoryRow>,
    pub tags: Vec<TagRow>,
    pub versions: Vec<VersionRow>,
    #[serde(rename = "studioBooks")]
    pub studio_books: Vec<StudioBookRow>,
    #[serde(rename = "studioManuscripts")]
    pub studio_manuscripts: AssetPage<ManuscriptRow>,
    #[serde(rename = "studioAudios")]
    pub studio_audios: AssetPage<AudioRow>,
    #[serde(rename = "studioVideos")]
    pub studio_videos: AssetPage<VideoRow>,
    pub collections: Vec<CollectionRow>,
    pub series: Vec<SeriesRow>,
    pub topics: Vec<TopicRow>,
}

/// A paginated asset list: the page's rows plus the paginator metadata.
#[derive(Serialize)]
pub struct AssetPage<T> {
    pub data: Vec<T>,
    pub meta: PageMeta,
}

/// The metadata shape of the PHP `LengthAwarePaginator`.
#[derive(Serialize)]
pub struct PageMeta {
    pub total: u64,
    pub per_page: u64,
    pub current_page: u64,
    pub last_page: u64,
    pub from: Option<u64>,
    pub to: Option<u64>,
}

impl<T> AssetPage<T> {
    fn from_paginator(paginator: Paginator<T>) -> Self {
        let (from, to) = if paginator.items().is_empty() {
            (None, None)
        } else {
            let from = (paginator.current_page() - 1) * paginator.per_page() + 1;
            let to = from + paginator.items().len() as u64 - 1;
            (Some(from), Some(to))
        };

        Self {
            meta: PageMeta {
                total: paginator.total(),
                per_page: paginator.per_page(),
                current_page: paginator.current_page(),
                last_page: paginator.last_page(),
                from,
                to,
            },
            data: paginator.into_items(),
        }
    }
}

#[derive(Serialize)]
pub struct BookRow {
    pub id: Uuid,
    pub serial: String,
    pub title: String,
    pub slug: String,
    pub author: Option<String>,
    pub isbn: Option<String>,
    pub status: String,
    pub description: Option<String>,
    pub has_cover: bool,
    pub has_file: bool,
    pub created_at_human: String,
    pub reader_url: String,
    pub studio_url: String,
    pub edit_url: String,
}

#[derive(Serialize)]
pub struct ManuscriptRow {
    pub id: Uuid,
    pub serial: String,
    pub code: Option<String>,
    pub title: String,
    pub original_title: Option<String>,
    pub slug: String,
    pub author: Option<String>,
    pub scribe: Option<String>,
    pub copy_date: Option<String>,
    pub century: Option<String>,
    pub parts_count: Option<String>,
    pub dimensions: Option<String>,
    pub lines_count: Option<String>,
    pub script_type: Option<String>,
    pub source_library: Option<String>,
    pub shelf_number: Option<String>,
    pub condition: Option<String>,
    pub status: String,
    pub notes: Option<String>,
    pub description: Option<String>,
    pub has_cover: bool,
    pub has_file: bool,
    pub created_at_human: String,
    pub reader_url: String,
    pub studio_url: String,
    pub edit_url: String,
}

#[derive(Serialize)]
pub struct AudioRow {
    pub id: Uuid,
    pub serial: String,
    pub code: Option<String>,
    pub title: String,
    pub slug: String,
    pub author: Option<String>,
    pub duration: Option<String>,
    pub format: Option<String>,
    pub bitrate: Option<String>,
    pub sample_rate: Option<String>,
    pub file_size: Option<String>,
    pub status: String,
    pub description: Option<String>,
    pub created_at_human: String,
    pub player_url: String,
    pub studio_url: String,
    pub edit_url: String,
}

#[derive(Serialize)]
pub struct VideoRow {
    pub id: Uuid,
    pub serial: String,
    pub code: Option<String>,
    pub title: String,
    pub slug: String,
    pub author: Option<String>,
    pub duration: Option<String>,
    pub format: Option<String>,
    pub file_size: Option<String>,
    pub status: String,
    pub description: Option<String>,
    pub created_at_human: String,
    pub player_url: String,
    pub studio_url: String,
    pub edit_url: String,
}

#[derive(Serialize)]
pub struct AuthorRow {
    pub id: Uuid,
    pub serial: String,
    pub name: String,
    pub slug: String,
    pub century_lived: Option<String>,
    pub lifespan: Option<String>,
    pub original_region: Option<String>,
    pub madhab: Option<String>,
    pub books_count: i64,
    pub bio: Option<String>,
    pub profile_url: String,
    pub edit_url: String,
}

#[derive(Serialize)]
pub struct PublisherRow {
    pub id: Uuid,
    pub serial: String,
    pub name: String,
    pub slug: String,
    pub country: Option<String>,
    pub established_year: Option<i32>,
    pub is_academic: bool,
    pub versions_count: i64,
    pub profile_url: String,
    pub edit_url: String,
}

#[derive(Serialize)]
pub struct DeletedRow {
    pub id: Uuid,
    pub title: String,
    pub type_label: &'static str,
    pub deleted_at_human: String,
    pub days_remaining: String,
    pub restore_url: String,
}

impl DeletedRow {
    fn new(id: Uuid, title: String, type_label: &'static str, deleted_at: Timestamp, base_url: &str) -> Self {
        Self {
            id,
            title,
            type_label,
            deleted_at_human: human_ago(deleted_at),
            days_remaining: days_remaining(deleted_at),
            restore_url: format!("{base_url}/{id}/restore"),
        }
    }
}

#[derive(Serialize)]
pub struct CategoryRow {
    pub id: Uuid,
    pub serial_number: i64,
    pub name: String,
    pub slug: String,
    pub books_count: i64,
}

#[derive(Serialize)]
pub struct TagRow {
    pub id: Uuid,
    pub serial_number: i64,
    pub name: String,
    pub slug: String,
    pub books_count: i64,
}

#[derive(Serialize)]
pub struct VersionRow {
    pub id: Uuid,
    pub title: Option<String>,
    pub edition_number: i32,
    pub versionable_title: Option<String>,
    pub versionable_type: String,
    pub versionable_slug: Option<String>,
    pub publisher_name: Option<String>,
    pub format: String,
    pub file_size_human: Option<String>,
    pub created_at_human: String,
}

#[derive(Serialize)]
pub struct StudioBookRow {
    pub id: Uuid,
    pub serial_number: String,
    pub title: String,
    pub slug: String,
    pub author: Option<String>,
    pub current_node: Option<String>,
    pub editor_name: Option<String>,
    pub updated_at_human: String,
    pub studio_url: String,
}

#[derive(Serialize)]
pub struct CollectionRow {
    pub id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub is_public: bool,
    pub user_name: Option<String>,
    pub entities_count: i64,
    pub show_url: String,
    pub edit_url: String,
    pub created_at_human: String,
}

#[derive(Serialize)]
pub struct SeriesRow {
    pub id: Uuid,
    pub title: String,
    pub description: Option<String>,
    pub order_column: i32,
    pub books_count: i64,
    pub show_url: String,
    pub edit_url: String,
    pub created_at_human: String,
}

#[derive(Serialize)]
pub struct TopicRow {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub books_count: i64,
}

#[derive(Serialize)]
pub struct RecentActivity {
    pub id: Uuid,
    #[serde(rename = "type")]
    pub kind: String,
    pub activity_type: String,
    pub description: Option<String>,
    pub entity_title: Option<String>,
    pub user_name: Option<String>,
    pub user_avatar_char: Option<String>,
    pub created_at: String,
}

#[derive(Serialize)]
pub struct RecentUser {
    pub id: Uuid,
    pub name: String,
    pub email: String,
    pub role: String,
    pub created_at: Option<String>,
}

/// Aggregate every cockpit prop in one pass.
pub async fn cockpit(filters: CockpitFilters) -> laravel::Result<Cockpit> {
    Ok(Cockpit {
        stats: stats::stats().await?,
        status_meta: stats::status_meta(),
        asset_statuses: stats::asset_statuses(),
        recent_activities: recent_activities().await?,
        recent_users: recent_users().await?,
        books: books_page(&filters).await?,
        manuscripts: manuscripts_page(&filters).await?,
        audios: audios_page(&filters).await?,
        videos: videos_page(&filters).await?,
        authors: authors_page(&filters).await?,
        publishers: publishers_page(&filters).await?,
        deletions: deletions().await?,
        categories: categories().await?,
        tags: tags().await?,
        versions: versions().await?,
        studio_books: studio_books(&filters).await?,
        studio_manuscripts: studio_manuscripts_page(&filters).await?,
        studio_audios: studio_audios_page(&filters).await?,
        studio_videos: studio_videos_page(&filters).await?,
        collections: collections().await?,
        series: series().await?,
        topics: topics().await?,
    })
}

/// Order a model query by the shared cockpit `sort`/`direction` parameters.
///
/// Unknown values fall back to newest first, and every ordering ends with the
/// primary key so rows keep a stable position across pages.
macro_rules! order_by_cockpit_sort {
    ($query:expr, $filters:expr, $id:expr, $latest:expr, { $($label:literal => ($column:expr, $default:literal)),* $(,)? }) => {{
        let query = $query;
        match $filters.sort.as_deref() {
            $(
                Some($label) => {
                    if $filters.sort_direction($default) == "asc" {
                        query.order_by($column.asc()).order_by($id.asc())
                    } else {
                        query.order_by($column.desc()).order_by($id.desc())
                    }
                }
            )*
            _ => query.order_by($latest.desc()).order_by($id.desc()),
        }
    }};
}

/// The statuses the request asks for, or `None` when it filters nothing.
///
/// An unknown status yields an empty list, which matches no rows, exactly like
/// comparing the status column against the raw value.
fn selected_statuses<T: Serialize + Copy>(filters: &CockpitFilters, all: &[T]) -> Option<Vec<T>> {
    let status = filters.status.as_deref()?;
    if status == "all" {
        return None;
    }

    Some(
        all.iter()
            .copied()
            .filter(|candidate| stats::status_value(candidate) == status)
            .collect(),
    )
}

fn books(filters: &CockpitFilters) -> db::Builder<Book> {
    let mut query = Book::query().filter(Book::is_visible());

    if let Some(search) = filters.search() {
        query =
            query.filter(Book::title.contains(search) | Book::author.contains(search) | Book::isbn.contains(search));
    }

    if let Some(statuses) = selected_statuses(filters, &BookStatus::ALL) {
        query = query.filter(Book::status.is_in(statuses));
    }

    if let Some(category) = filters.category_id() {
        query = query.filter(Book::categories.exists_where(Category::id.eq(category)));
    }

    order_by_cockpit_sort!(query, filters, Book::id, Book::created_at, {
        "الأحدث" => (Book::created_at, "desc"),
        "الأقدم" => (Book::created_at, "asc"),
        "أبجدياً" => (Book::title, "asc"),
        "الصفحات" => (Book::serial_number, "desc"),
    })
}

fn manuscripts(filters: &CockpitFilters) -> db::Builder<Manuscript> {
    let mut query = Manuscript::query().filter(Manuscript::is_visible());

    if let Some(search) = filters.search() {
        query = query.filter(
            Manuscript::title.contains(search)
                | Manuscript::scribe.contains(search)
                | Manuscript::catalog_number.contains(search)
                | Manuscript::original_title.contains(search),
        );
    }

    if let Some(statuses) = selected_statuses(filters, &ManuscriptStatus::ALL) {
        query = query.filter(Manuscript::status.is_in(statuses));
    }

    if let Some(category) = filters.category_id() {
        query = query.filter(Manuscript::categories.exists_where(Category::id.eq(category)));
    }

    order_by_cockpit_sort!(query, filters, Manuscript::id, Manuscript::created_at, {
        "الأحدث" => (Manuscript::created_at, "desc"),
        "الأقدم" => (Manuscript::created_at, "asc"),
        "أبجدياً" => (Manuscript::title, "asc"),
        "الأجزاء" => (Manuscript::parts, "desc"),
    })
}

fn audios(filters: &CockpitFilters) -> db::Builder<Audio> {
    let mut query = Audio::query().filter(Audio::is_visible());

    if let Some(search) = filters.search() {
        query = query.filter(Audio::title.contains(search) | Audio::code.contains(search));
    }

    if let Some(statuses) = selected_statuses(filters, &MediaStatus::ALL) {
        query = query.filter(Audio::status.is_in(statuses));
    }

    if let Some(category) = filters.category_id() {
        query = query.filter(Audio::categories.exists_where(Category::id.eq(category)));
    }

    order_by_cockpit_sort!(query, filters, Audio::id, Audio::created_at, {
        "الأحدث" => (Audio::created_at, "desc"),
        "الأقدم" => (Audio::created_at, "asc"),
        "أبجدياً" => (Audio::title, "asc"),
        "المدة" => (Audio::duration_ms, "desc"),
    })
}

fn videos(filters: &CockpitFilters) -> db::Builder<Video> {
    let mut query = Video::query().filter(Video::is_visible());

    if let Some(search) = filters.search() {
        query = query.filter(Video::title.contains(search) | Video::code.contains(search));
    }

    if let Some(statuses) = selected_statuses(filters, &MediaStatus::ALL) {
        query = query.filter(Video::status.is_in(statuses));
    }

    if let Some(category) = filters.category_id() {
        query = query.filter(Video::categories.exists_where(Category::id.eq(category)));
    }

    order_by_cockpit_sort!(query, filters, Video::id, Video::created_at, {
        "الأحدث" => (Video::created_at, "desc"),
        "الأقدم" => (Video::created_at, "asc"),
        "أبجدياً" => (Video::title, "asc"),
        "المدة" => (Video::duration_ms, "desc"),
    })
}

fn authors(filters: &CockpitFilters) -> db::Builder<Author> {
    let mut query = Author::query().filter(Author::is_visible());

    if let Some(search) = filters.search() {
        query = query.filter(
            Author::full_name.contains(search) | Author::famous_name.contains(search) | Author::bio.contains(search),
        );
    }

    order_by_cockpit_sort!(query, filters, Author::id, Author::created_at, {
        "الأحدث" => (Author::created_at, "desc"),
        "الأقدم" => (Author::created_at, "asc"),
        "أبجدياً" => (Author::full_name, "asc"),
        "الكتب" => (
            db::raw!(
                "(SELECT COUNT(*) FROM authorables \
                 WHERE authorables.author_id = authors.id AND authorables.authorable_type = 'book')"
            ),
            "desc"
        ),
    })
}

fn publishers(filters: &CockpitFilters) -> db::Builder<Publisher> {
    let mut query = Publisher::query().filter(Publisher::is_visible());

    if let Some(search) = filters.search() {
        query = query.filter(Publisher::name.contains(search));
    }

    order_by_cockpit_sort!(query, filters, Publisher::id, Publisher::created_at, {
        "الأحدث" => (Publisher::created_at, "desc"),
        "الأقدم" => (Publisher::created_at, "asc"),
        "أبجدياً" => (Publisher::name, "asc"),
    })
}

async fn books_page(filters: &CockpitFilters) -> laravel::Result<AssetPage<BookRow>> {
    let page = books(filters)
        .with(Book::authors)
        .paginate(filters.page_size())
        .page(filters.page_number())
        .await?;

    let ids: Vec<Uuid> = page.items().iter().map(|book| book.id).collect();
    let with_versions: HashSet<Uuid> = if ids.is_empty() {
        HashSet::new()
    } else {
        db::table("versions")
            .filter(
                col("versionable_type").eq("book") & col("versionable_id").is_in(&ids) & col("deleted_at").is_null(),
            )
            .pluck::<Uuid>("versionable_id")
            .await?
            .into_iter()
            .collect()
    };

    Ok(AssetPage::from_paginator(page.map(|book| {
        let author = author_name(book.author.clone(), &book.authors);
        let reader_url = format!("/books/{}/reader", book.slug);
        let studio_url = format!("/studio/book/{}", book.slug);
        let edit_url = format!("/books/{}/edit", book.id);

        BookRow {
            id: book.id,
            serial: serial(book.serial_number),
            title: book.title,
            slug: book.slug,
            author,
            isbn: optional_text(book.isbn),
            status: stats::status_value(&book.status),
            description: optional_text(book.description),
            has_cover: book.cover_path.is_some(),
            has_file: book.file_path.is_some() || with_versions.contains(&book.id),
            created_at_human: human_ago(book.created_at),
            reader_url,
            studio_url,
            edit_url,
        }
    })))
}

async fn manuscripts_page(filters: &CockpitFilters) -> laravel::Result<AssetPage<ManuscriptRow>> {
    let page = manuscripts(filters)
        .with(Manuscript::authors)
        .paginate(filters.page_size())
        .page(filters.page_number())
        .await?;

    Ok(AssetPage::from_paginator(page.map(manuscript_row)))
}

/// The studio's manuscript queue: the shared list pipeline narrowed to the
/// statuses its counter counts.
async fn studio_manuscripts_page(filters: &CockpitFilters) -> laravel::Result<AssetPage<ManuscriptRow>> {
    let page = manuscripts(filters)
        .filter(Manuscript::status.is_in(stats::STUDIO_MANUSCRIPT_STATUSES))
        .with(Manuscript::authors)
        .paginate(filters.page_size())
        .page(filters.page_number())
        .await?;

    Ok(AssetPage::from_paginator(page.map(manuscript_row)))
}

async fn audios_page(filters: &CockpitFilters) -> laravel::Result<AssetPage<AudioRow>> {
    let page = audios(filters)
        .with(Audio::authors)
        .paginate(filters.page_size())
        .page(filters.page_number())
        .await?;

    Ok(AssetPage::from_paginator(page.map(audio_row)))
}

/// The studio's audio queue, narrowed to the statuses its counter counts.
async fn studio_audios_page(filters: &CockpitFilters) -> laravel::Result<AssetPage<AudioRow>> {
    let page = audios(filters)
        .filter(Audio::status.is_in(stats::STUDIO_MEDIA_STATUSES))
        .with(Audio::authors)
        .paginate(filters.page_size())
        .page(filters.page_number())
        .await?;

    Ok(AssetPage::from_paginator(page.map(audio_row)))
}

async fn videos_page(filters: &CockpitFilters) -> laravel::Result<AssetPage<VideoRow>> {
    let page = videos(filters)
        .with(Video::authors)
        .paginate(filters.page_size())
        .page(filters.page_number())
        .await?;

    Ok(AssetPage::from_paginator(page.map(video_row)))
}

/// The studio's video queue, narrowed to the statuses its counter counts.
async fn studio_videos_page(filters: &CockpitFilters) -> laravel::Result<AssetPage<VideoRow>> {
    let page = videos(filters)
        .filter(Video::status.is_in(stats::STUDIO_MEDIA_STATUSES))
        .with(Video::authors)
        .paginate(filters.page_size())
        .page(filters.page_number())
        .await?;

    Ok(AssetPage::from_paginator(page.map(video_row)))
}

async fn authors_page(filters: &CockpitFilters) -> laravel::Result<AssetPage<AuthorRow>> {
    let page = authors(filters)
        .paginate(filters.page_size())
        .page(filters.page_number())
        .await?;

    let ids: Vec<Uuid> = page.items().iter().map(|author| author.id).collect();
    let books_count: HashMap<Uuid, i64> = if ids.is_empty() {
        HashMap::new()
    } else {
        db::table("authorables")
            .filter(col("authorable_type").eq("book") & col("author_id").is_in(&ids))
            .select(("author_id", col("*").count().alias("count")))
            .group_by(["author_id"])
            .get::<(Uuid, i64)>()
            .await?
            .into_iter()
            .collect()
    };

    Ok(AssetPage::from_paginator(page.map(|author| {
        let count = books_count.get(&author.id).copied().unwrap_or(0);

        author_row(author, count)
    })))
}

async fn publishers_page(filters: &CockpitFilters) -> laravel::Result<AssetPage<PublisherRow>> {
    let page = publishers(filters)
        .paginate(filters.page_size())
        .page(filters.page_number())
        .await?;

    let ids: Vec<Uuid> = page.items().iter().map(|publisher| publisher.id).collect();
    let versions_count: HashMap<Uuid, i64> = if ids.is_empty() {
        HashMap::new()
    } else {
        db::table("versions")
            .filter(col("deleted_at").is_null() & col("publisher_id").is_in(&ids))
            .select(("publisher_id", col("*").count().alias("count")))
            .group_by(["publisher_id"])
            .get::<(Uuid, i64)>()
            .await?
            .into_iter()
            .collect()
    };

    Ok(AssetPage::from_paginator(page.map(|publisher| {
        let count = versions_count.get(&publisher.id).copied().unwrap_or(0);

        publisher_row(publisher, count)
    })))
}

fn manuscript_row(manuscript: Manuscript) -> ManuscriptRow {
    let author = author_name(None, &manuscript.authors);
    let original_title = optional_text(manuscript.original_title.clone());
    let copy_date = optional_text(manuscript.copy_date.clone());
    let century = manuscript.century.map(|century| format!("القرن {century}هـ"));
    let parts_count = optional_text(manuscript.parts.clone()).map(|parts| format!("{parts} أجزاء"));
    let dimensions = manuscript
        .width_cm
        .as_ref()
        .zip(manuscript.height_cm.as_ref())
        .map(|(width, height)| format!("{} × {} سم", decimal_text(width), decimal_text(height)));
    let lines_count = manuscript.lines_per_page.map(|lines| format!("{lines} سطر"));
    let script_type = optional_text(manuscript.script_type.clone());
    let source_library =
        optional_text(manuscript.repository.clone()).or_else(|| optional_text(manuscript.collection_name.clone()));
    let shelf_number =
        optional_text(manuscript.catalog_number.clone()).or_else(|| optional_text(manuscript.shelf_mark.clone()));
    let condition = optional_text(manuscript.physical_condition.clone());
    let status = stats::status_value(&manuscript.status);
    let notes = optional_text(manuscript.notes.clone());
    let description = optional_text(manuscript.description.clone());
    let reader_url = format!("/reader/manuscript/{}", manuscript.slug);
    let studio_url = format!("/studio/manuscript/{}", manuscript.slug);
    let edit_url = format!("/manuscripts/{}/edit", manuscript.id);

    ManuscriptRow {
        id: manuscript.id,
        serial: serial(manuscript.serial_number),
        code: optional_text(manuscript.code),
        title: manuscript.title,
        original_title,
        slug: manuscript.slug,
        author,
        scribe: optional_text(manuscript.scribe),
        copy_date,
        century,
        parts_count,
        dimensions,
        lines_count,
        script_type,
        source_library,
        shelf_number,
        condition,
        status,
        notes,
        description,
        has_cover: manuscript.cover_path.is_some(),
        has_file: manuscript.file_path.is_some(),
        created_at_human: human_ago(manuscript.created_at),
        reader_url,
        studio_url,
        edit_url,
    }
}

fn audio_row(audio: Audio) -> AudioRow {
    let author = author_name(audio.speaker.clone(), &audio.authors);
    let duration = (audio.duration_ms > 0).then(|| duration_hms(audio.duration_ms));
    let format = optional_text(Some(audio.format.clone())).map(|format| format.to_uppercase());
    let bitrate = audio.bitrate.map(|bitrate| format!("{bitrate} kbps"));
    let sample_rate = audio.sample_rate.map(|rate| format!("{rate} Hz"));
    let file_size = (audio.file_size_bytes > 0).then(|| file_size_human(audio.file_size_bytes));
    let player_url = format!("/audios/{}/player", audio.slug);
    let studio_url = format!("/studio/audio/{}", audio.slug);
    let edit_url = format!("/audios/{}/edit", audio.id);

    AudioRow {
        id: audio.id,
        serial: serial(audio.serial_number),
        code: optional_text(audio.code),
        title: audio.title,
        slug: audio.slug,
        author,
        duration,
        format,
        bitrate,
        sample_rate,
        file_size,
        status: stats::status_value(&audio.status),
        description: optional_text(audio.description),
        created_at_human: human_ago(audio.created_at),
        player_url,
        studio_url,
        edit_url,
    }
}

fn video_row(video: Video) -> VideoRow {
    let author = author_name(video.speaker.clone(), &video.authors);
    let duration = (video.duration_ms > 0).then(|| duration_hms(video.duration_ms));
    let format = optional_text(Some(video.format.clone())).map(|format| format.to_uppercase());
    let file_size = (video.file_size_bytes > 0).then(|| file_size_human(video.file_size_bytes));
    let player_url = format!("/videos/{}/player", video.slug);
    let studio_url = format!("/studio/video/{}", video.slug);
    let edit_url = format!("/videos/{}/edit", video.id);

    VideoRow {
        id: video.id,
        serial: serial(video.serial_number),
        code: optional_text(video.code),
        title: video.title,
        slug: video.slug,
        author,
        duration,
        format,
        file_size,
        status: stats::status_value(&video.status),
        description: optional_text(video.description),
        created_at_human: human_ago(video.created_at),
        player_url,
        studio_url,
        edit_url,
    }
}

fn author_row(author: Author, books_count: i64) -> AuthorRow {
    let century_lived = author.century_hijri.map(|century| format!("القرن {century} هـ"));
    let lifespan = match (author.birth_hijri_year, author.death_hijri_year) {
        (Some(birth), Some(death)) => Some(format!("{birth} - {death} هـ")),
        (_, Some(death)) => Some(format!("توفي {death} هـ")),
        _ => None,
    };
    let original_region = optional_text(author.original_region.clone());
    let madhab = optional_text(author.madhab.clone());
    let bio = optional_text(author.bio.clone());
    let profile_url = format!("/authors/{}", author.id);
    let edit_url = format!("/authors/{}/edit", author.id);

    AuthorRow {
        id: author.id,
        serial: serial(author.serial_number),
        name: author.full_name,
        slug: author.slug,
        century_lived,
        lifespan,
        original_region,
        madhab,
        books_count,
        bio,
        profile_url,
        edit_url,
    }
}

fn publisher_row(publisher: Publisher, versions_count: i64) -> PublisherRow {
    let profile_url = format!("/publishers/{}", publisher.id);
    let edit_url = format!("/publishers/{}/edit", publisher.id);

    PublisherRow {
        id: publisher.id,
        serial: serial(publisher.serial_number),
        name: publisher.name,
        slug: publisher.slug,
        country: optional_text(publisher.country_code),
        established_year: publisher.establishment_year,
        is_academic: publisher.is_academic,
        versions_count,
        profile_url,
        edit_url,
    }
}

async fn recent_activities() -> laravel::Result<Vec<RecentActivity>> {
    let activities = Activity::query()
        .with(Activity::user)
        .order_by(Activity::created_at.desc())
        .order_by(Activity::id.desc())
        .limit(10)
        .get()
        .await?;
    let titles = entity_titles(&activities).await?;

    Ok(activities
        .into_iter()
        .map(|activity| {
            let kind = activity.entity_type.name().to_lowercase();
            let entity_title = titles.get(&(kind.clone(), activity.entity_id)).cloned();
            let user_name = activity
                .user
                .as_ref()
                .and_then(|user| optional_text(Some(user.name.clone())));
            let user_avatar_char = user_name
                .as_ref()
                .and_then(|name| name.chars().next())
                .map(String::from);

            RecentActivity {
                id: activity.id,
                kind,
                activity_type: activity.activity_type,
                description: optional_text(activity.description),
                entity_title,
                user_name,
                user_avatar_char,
                created_at: human_ago(activity.created_at),
            }
        })
        .collect())
}

/// Resolve the titles of the entities the recent activities point at, one query
/// per entity type instead of one per activity.
async fn entity_titles(activities: &[Activity]) -> laravel::Result<HashMap<(String, Uuid), String>> {
    let mut ids: HashMap<&str, Vec<Uuid>> = HashMap::new();
    for activity in activities {
        ids.entry(activity.entity_type.name())
            .or_default()
            .push(activity.entity_id);
    }

    let mut titles = HashMap::new();
    if let Some(book_ids) = ids.get("book") {
        for book in Book::query()
            .filter(Book::is_visible() & Book::id.is_in(book_ids))
            .get()
            .await?
        {
            titles.insert(("book".to_owned(), book.id), book.title);
        }
    }
    if let Some(manuscript_ids) = ids.get("manuscript") {
        for manuscript in Manuscript::query()
            .filter(Manuscript::is_visible() & Manuscript::id.is_in(manuscript_ids))
            .get()
            .await?
        {
            titles.insert(("manuscript".to_owned(), manuscript.id), manuscript.title);
        }
    }
    if let Some(audio_ids) = ids.get("audio") {
        for audio in Audio::query()
            .filter(Audio::is_visible() & Audio::id.is_in(audio_ids))
            .get()
            .await?
        {
            titles.insert(("audio".to_owned(), audio.id), audio.title);
        }
    }
    if let Some(video_ids) = ids.get("video") {
        for video in Video::query()
            .filter(Video::is_visible() & Video::id.is_in(video_ids))
            .get()
            .await?
        {
            titles.insert(("video".to_owned(), video.id), video.title);
        }
    }
    if let Some(node_ids) = ids.get("content_node") {
        for node in ContentNode::query()
            .filter(ContentNode::is_visible() & ContentNode::id.is_in(node_ids))
            .get()
            .await?
        {
            titles.insert(("content_node".to_owned(), node.id), node.title);
        }
    }

    Ok(titles)
}

async fn recent_users() -> laravel::Result<Vec<RecentUser>> {
    Ok(User::query()
        .order_by(User::created_at.desc())
        .order_by(User::id.desc())
        .limit(50)
        .get()
        .await?
        .into_iter()
        .map(|user| RecentUser {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role.value().to_owned(),
            created_at: user.created_at.map(human_ago),
        })
        .collect())
}

/// The trash lists soft-deleted rows from the entity tables themselves; the
/// separate `deletions` audit table is not used by this cockpit.
async fn deletions() -> laravel::Result<Vec<DeletedRow>> {
    let mut rows = Vec::new();

    for book in Book::query()
        .filter(Book::deleted_at.is_not_null())
        .order_by(Book::deleted_at.desc())
        .limit(10)
        .get()
        .await?
    {
        if let Some(deleted_at) = book.deleted_at {
            rows.push(DeletedRow::new(
                book.id,
                book.title,
                "كتاب / Book",
                deleted_at,
                "/books",
            ));
        }
    }
    for manuscript in Manuscript::query()
        .filter(Manuscript::deleted_at.is_not_null())
        .order_by(Manuscript::deleted_at.desc())
        .limit(10)
        .get()
        .await?
    {
        if let Some(deleted_at) = manuscript.deleted_at {
            rows.push(DeletedRow::new(
                manuscript.id,
                manuscript.title,
                "مخطوط / Manuscript",
                deleted_at,
                "/manuscripts",
            ));
        }
    }
    for audio in Audio::query()
        .filter(Audio::deleted_at.is_not_null())
        .order_by(Audio::deleted_at.desc())
        .limit(10)
        .get()
        .await?
    {
        if let Some(deleted_at) = audio.deleted_at {
            rows.push(DeletedRow::new(
                audio.id,
                audio.title,
                "صوتي / Audio",
                deleted_at,
                "/audios",
            ));
        }
    }
    for video in Video::query()
        .filter(Video::deleted_at.is_not_null())
        .order_by(Video::deleted_at.desc())
        .limit(10)
        .get()
        .await?
    {
        if let Some(deleted_at) = video.deleted_at {
            rows.push(DeletedRow::new(
                video.id,
                video.title,
                "مرئي / Video",
                deleted_at,
                "/videos",
            ));
        }
    }
    for author in Author::query()
        .filter(Author::deleted_at.is_not_null())
        .order_by(Author::deleted_at.desc())
        .limit(10)
        .get()
        .await?
    {
        if let Some(deleted_at) = author.deleted_at {
            rows.push(DeletedRow::new(
                author.id,
                author.full_name,
                "مؤلف / Author",
                deleted_at,
                "/authors",
            ));
        }
    }

    Ok(rows)
}

async fn categories() -> laravel::Result<Vec<CategoryRow>> {
    let categories = Category::query()
        .filter(Category::is_visible())
        .order_by(Category::name)
        .get()
        .await?;
    let books_count = grouped_counts("categorizables", "category_id", Some(col("entity_type").eq("book"))).await?;

    Ok(categories
        .into_iter()
        .map(|category| CategoryRow {
            id: category.id,
            serial_number: category.serial_number,
            name: category.name,
            slug: category.slug,
            books_count: books_count.get(&category.id).copied().unwrap_or(0),
        })
        .collect())
}

async fn tags() -> laravel::Result<Vec<TagRow>> {
    let books_count = grouped_counts("taggables", "tag_id", Some(col("entity_type").eq("book"))).await?;
    let mut tags: Vec<TagRow> = Tag::query()
        .get()
        .await?
        .into_iter()
        .map(|tag| TagRow {
            id: tag.id,
            serial_number: tag.serial_number,
            name: tag.name,
            slug: tag.slug,
            books_count: books_count.get(&tag.id).copied().unwrap_or(0),
        })
        .collect();

    tags.sort_by(|left, right| {
        right
            .books_count
            .cmp(&left.books_count)
            .then_with(|| left.serial_number.cmp(&right.serial_number))
    });
    tags.truncate(50);

    Ok(tags)
}

#[derive(db::FromRow)]
struct VersionRecord {
    id: Uuid,
    title: Option<String>,
    edition_number: i32,
    versionable_type: String,
    versionable_id: Uuid,
    publisher_id: Option<Uuid>,
    format: String,
    file_size_bytes: i64,
    created_at: Timestamp,
}

async fn versions() -> laravel::Result<Vec<VersionRow>> {
    let records: Vec<VersionRecord> = db::table("versions")
        .filter(col("deleted_at").is_null())
        .select([
            "id",
            "title",
            "edition_number",
            "versionable_type",
            "versionable_id",
            "publisher_id",
            "format",
            "file_size_bytes",
            "created_at",
        ])
        .order_by(col("created_at").desc())
        .order_by(col("id").desc())
        .limit(50)
        .get()
        .await?;

    let mut ids: HashMap<&str, Vec<Uuid>> = HashMap::new();
    for record in &records {
        ids.entry(record.versionable_type.as_str())
            .or_default()
            .push(record.versionable_id);
    }

    let mut targets: HashMap<(String, Uuid), (String, String)> = HashMap::new();
    if let Some(book_ids) = ids.get("book") {
        for book in Book::query()
            .filter(Book::is_visible() & Book::id.is_in(book_ids))
            .get()
            .await?
        {
            targets.insert(("book".to_owned(), book.id), (book.title, book.slug));
        }
    }
    if let Some(manuscript_ids) = ids.get("manuscript") {
        for manuscript in Manuscript::query()
            .filter(Manuscript::is_visible() & Manuscript::id.is_in(manuscript_ids))
            .get()
            .await?
        {
            targets.insert(
                ("manuscript".to_owned(), manuscript.id),
                (manuscript.title, manuscript.slug),
            );
        }
    }
    if let Some(audio_ids) = ids.get("audio") {
        for audio in Audio::query()
            .filter(Audio::is_visible() & Audio::id.is_in(audio_ids))
            .get()
            .await?
        {
            targets.insert(("audio".to_owned(), audio.id), (audio.title, audio.slug));
        }
    }
    if let Some(video_ids) = ids.get("video") {
        for video in Video::query()
            .filter(Video::is_visible() & Video::id.is_in(video_ids))
            .get()
            .await?
        {
            targets.insert(("video".to_owned(), video.id), (video.title, video.slug));
        }
    }

    let publisher_ids: Vec<Uuid> = records.iter().filter_map(|record| record.publisher_id).collect();
    let publishers: HashMap<Uuid, String> = if publisher_ids.is_empty() {
        HashMap::new()
    } else {
        Publisher::query()
            .filter(Publisher::is_visible() & Publisher::id.is_in(&publisher_ids))
            .get()
            .await?
            .into_iter()
            .map(|publisher| (publisher.id, publisher.name))
            .collect()
    };

    Ok(records
        .into_iter()
        .map(|record| {
            let target = targets.get(&(record.versionable_type.clone(), record.versionable_id));
            let versionable_title = target.and_then(|target| optional_text(Some(target.0.clone())));
            let versionable_slug = target.and_then(|target| optional_text(Some(target.1.clone())));
            let publisher_name = record
                .publisher_id
                .and_then(|publisher| publishers.get(&publisher).cloned())
                .and_then(|name| optional_text(Some(name)));

            VersionRow {
                id: record.id,
                title: optional_text(record.title),
                edition_number: record.edition_number,
                versionable_title,
                versionable_type: record.versionable_type,
                versionable_slug,
                publisher_name,
                format: record.format.to_uppercase(),
                file_size_human: (record.file_size_bytes > 0).then(|| file_size_human(record.file_size_bytes)),
                created_at_human: human_ago(record.created_at),
            }
        })
        .collect())
}

#[derive(db::FromRow)]
struct LatestContentNode {
    entity_id: Uuid,
    title: String,
    last_editor_id: Option<Uuid>,
}

/// The studio's book queue: the shared book list pipeline narrowed to the
/// statuses its counter counts.
async fn studio_books(filters: &CockpitFilters) -> laravel::Result<Vec<StudioBookRow>> {
    let books: Vec<Book> = books(filters)
        .filter(Book::status.is_in(stats::STUDIO_BOOK_STATUSES))
        .with(Book::authors)
        .limit(20)
        .get()
        .await?;

    let ids: Vec<Uuid> = books.iter().map(|book| book.id).collect();
    let nodes: HashMap<Uuid, LatestContentNode> = if ids.is_empty() {
        HashMap::new()
    } else {
        let records: Vec<LatestContentNode> = db::table("content_nodes")
            .filter(col("deleted_at").is_null() & col("entity_type").eq("book") & col("entity_id").is_in(&ids))
            .select(["entity_id", "title", "last_editor_id"])
            .order_by(col("updated_at").desc())
            .order_by(col("id").desc())
            .get()
            .await?;

        let mut latest = HashMap::new();
        for record in records {
            latest.entry(record.entity_id).or_insert(record);
        }
        latest
    };

    let editor_ids: Vec<Uuid> = nodes.values().filter_map(|node| node.last_editor_id).collect();
    let editors: HashMap<Uuid, String> = if editor_ids.is_empty() {
        HashMap::new()
    } else {
        User::query()
            .filter(User::id.is_in(&editor_ids))
            .get()
            .await?
            .into_iter()
            .map(|user| (user.id, user.name))
            .collect()
    };

    Ok(books
        .into_iter()
        .map(|book| {
            let author = author_name(book.author.clone(), &book.authors);
            let latest = nodes.get(&book.id);
            let current_node = latest.and_then(|node| optional_text(Some(node.title.clone())));
            let editor_name = latest
                .and_then(|node| node.last_editor_id)
                .and_then(|editor_id| editors.get(&editor_id).cloned())
                .and_then(|name| optional_text(Some(name)));
            let studio_url = format!("/studio/book/{}", book.slug);

            StudioBookRow {
                id: book.id,
                serial_number: serial(book.serial_number),
                title: book.title,
                slug: book.slug,
                author,
                current_node,
                editor_name,
                updated_at_human: human_ago(book.updated_at),
                studio_url,
            }
        })
        .collect())
}

async fn collections() -> laravel::Result<Vec<CollectionRow>> {
    let collections = Collection::query()
        .filter(Collection::is_visible())
        .with(Collection::user)
        .order_by(Collection::created_at.desc())
        .order_by(Collection::id.desc())
        .limit(50)
        .get()
        .await?;
    let entities_count = grouped_counts(
        "collectables",
        "collection_id",
        Some(col("entity_type").is_in(["book", "manuscript", "audio", "video"])),
    )
    .await?;

    Ok(collections
        .into_iter()
        .map(|collection| {
            let show_url = format!("/collections/{}", collection.id);
            let edit_url = format!("/collections/{}/edit", collection.id);

            CollectionRow {
                id: collection.id,
                name: collection.name,
                description: optional_text(collection.description),
                is_public: collection.is_public,
                user_name: collection
                    .user
                    .as_ref()
                    .and_then(|user| optional_text(Some(user.name.clone()))),
                entities_count: entities_count.get(&collection.id).copied().unwrap_or(0),
                show_url,
                edit_url,
                created_at_human: human_ago(collection.created_at),
            }
        })
        .collect())
}

async fn series() -> laravel::Result<Vec<SeriesRow>> {
    let series = Series::query()
        .filter(Series::is_visible())
        .order_by(Series::created_at.desc())
        .order_by(Series::id.desc())
        .limit(50)
        .get()
        .await?;
    let books_count = grouped_counts("seriables", "series_id", Some(col("entity_type").eq("book"))).await?;

    Ok(series
        .into_iter()
        .map(|series| {
            let show_url = format!("/series/{}", series.id);
            let edit_url = format!("/series/{}/edit", series.id);

            SeriesRow {
                id: series.id,
                title: series.title,
                description: optional_text(series.description),
                order_column: series.order_column,
                books_count: books_count.get(&series.id).copied().unwrap_or(0),
                show_url,
                edit_url,
                created_at_human: human_ago(series.created_at),
            }
        })
        .collect())
}

async fn topics() -> laravel::Result<Vec<TopicRow>> {
    let topics = Topic::query()
        .filter(Topic::is_visible())
        .order_by(Topic::name)
        .limit(50)
        .get()
        .await?;
    let books_count = grouped_counts("book_topic", "topic_id", None).await?;

    Ok(topics
        .into_iter()
        .map(|topic| TopicRow {
            id: topic.id,
            name: topic.name,
            slug: topic.slug,
            books_count: books_count.get(&topic.id).copied().unwrap_or(0),
        })
        .collect())
}

/// Count rows of a pivot table per owning key, optionally restricted to one kind
/// of related entity.
async fn grouped_counts(
    table: &str,
    key: &str,
    condition: Option<db::Condition>,
) -> laravel::Result<HashMap<Uuid, i64>> {
    let rows: Vec<(Uuid, i64)> = db::table(table)
        .filter(condition)
        .select((key, col("*").count().alias("count")))
        .group_by([key])
        .get()
        .await?;

    Ok(rows.into_iter().collect())
}

fn optional_text(value: Option<String>) -> Option<String> {
    value.filter(|text| !text.trim().is_empty())
}

fn author_name(primary: Option<String>, authors: &[Author]) -> Option<String> {
    optional_text(primary).or_else(|| {
        authors
            .first()
            .and_then(|author| optional_text(Some(author.full_name.clone())))
    })
}

fn decimal_text(value: &Decimal) -> String {
    value.normalized().to_string()
}

fn serial(number: i64) -> String {
    format!("#{number:05}")
}

fn duration_hms(milliseconds: i64) -> String {
    let seconds = milliseconds.max(0) / 1000;

    format!(
        "{:02}:{:02}:{:02}",
        seconds / 3_600,
        (seconds % 3_600) / 60,
        seconds % 60
    )
}

fn file_size_human(bytes: i64) -> String {
    const MIB: f64 = 1_048_576.0;

    let bytes = bytes.max(0) as f64;
    if bytes >= 1_024.0 * MIB {
        format!("{:.1} GB", bytes / (1_024.0 * MIB))
    } else {
        format!("{:.1} MB", bytes / MIB)
    }
}

/// A relative time in Arabic, mirroring `diffForHumans` for past timestamps.
fn human_ago(timestamp: Timestamp) -> String {
    let seconds = -laravel::now().timestamp().diff_in_seconds(&timestamp);

    let (count, singular, dual, plural, many) = match seconds {
        seconds if seconds < 60 => return "منذ لحظات".to_owned(),
        seconds if seconds < 3_600 => (seconds / 60, "دقيقة", "دقيقتين", "دقائق", "دقيقة"),
        seconds if seconds < 86_400 => (seconds / 3_600, "ساعة", "ساعتين", "ساعات", "ساعة"),
        seconds if seconds < 2_592_000 => (seconds / 86_400, "يوم", "يومين", "أيام", "يوماً"),
        seconds if seconds < 31_536_000 => (seconds / 2_592_000, "شهر", "شهرين", "أشهر", "شهراً"),
        seconds => (seconds / 31_536_000, "سنة", "سنتين", "سنوات", "سنة"),
    };

    match count {
        1 => format!("منذ {singular}"),
        2 => format!("منذ {dual}"),
        3..=10 => format!("منذ {count} {plural}"),
        _ => format!("منذ {count} {many}"),
    }
}

/// Days left before a soft-deleted row leaves the trash bin.
fn days_remaining(deleted_at: Timestamp) -> String {
    const RETENTION_DAYS: i64 = 30;

    let elapsed = -laravel::now().timestamp().diff_in_days(&deleted_at);

    format!("باقي {} يوماً", (RETENTION_DAYS - elapsed).max(0))
}
