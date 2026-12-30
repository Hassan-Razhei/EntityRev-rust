use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::MorphType;
use laravel::prelude::*;
use laravel::str::Uuid;
use serde::Serialize;

use crate::models::{
    Activity, Audio, Author, Book, Booker, Category, Collection, Comment, CommentStatus, Deletion, InteractionEntity,
    Language, Manuscript, Note, Publisher, Series, Shelf, Tag, Topic, User, Video,
};

const MAX_TERM_LENGTH: usize = 100;
const TERM_TOO_LONG: &str = "كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.";

#[laravel::query]
#[derive(Serialize)]
pub struct SearchFilters {
    #[default]
    // Keep overlong terms so the page can explain why they were not searched.
    pub q: String,
}

/// One matching record, trimmed to what the results list shows.
#[derive(Serialize)]
pub struct SearchHit {
    pub id: Uuid,
    pub title: String,
}

/// The first few matches of every searchable kind.
#[derive(Serialize, Default)]
pub struct SearchResults {
    pub books: Vec<SearchHit>,
    pub manuscripts: Vec<SearchHit>,
    pub audios: Vec<SearchHit>,
    pub videos: Vec<SearchHit>,
    pub authors: Vec<SearchHit>,
    pub publishers: Vec<SearchHit>,
    pub bookers: Vec<SearchHit>,
    pub categories: Vec<SearchHit>,
    pub topics: Vec<SearchHit>,
    pub series: Vec<SearchHit>,
    pub collections: Vec<SearchHit>,
    pub tags: Vec<SearchHit>,
    pub languages: Vec<SearchHit>,
    pub shelves: Vec<SearchHit>,
    pub comments: Vec<SearchHit>,
    pub notes: Vec<SearchHit>,
    pub activities: Vec<SearchHit>,
    pub deletions: Vec<SearchHit>,
}

#[derive(Serialize, Default)]
pub struct SearchTotals {
    pub books: u64,
    pub manuscripts: u64,
    pub audios: u64,
    pub videos: u64,
    pub authors: u64,
    pub publishers: u64,
    pub bookers: u64,
    pub categories: u64,
    pub topics: u64,
    pub series: u64,
    pub collections: u64,
    pub tags: u64,
    pub languages: u64,
    pub shelves: u64,
    pub comments: u64,
    pub notes: u64,
    pub activities: u64,
    pub deletions: u64,
}

pub async fn show(user: Authenticated<User>, Query(filters): Query<SearchFilters>) -> laravel::Result<Page> {
    let term = filters.q.trim();
    let validation_error = (term.chars().count() > MAX_TERM_LENGTH).then(|| TERM_TOO_LONG.to_owned());
    let can_view_restricted = user.can_view_restricted();

    let (results, totals) = if validation_error.is_some() || term.is_empty() {
        (SearchResults::default(), SearchTotals::default())
    } else {
        let (books, books_total) = books(term, can_view_restricted).await?;
        let (manuscripts, manuscripts_total) = manuscripts(term, can_view_restricted).await?;
        let (audios, audios_total) = audios(term, can_view_restricted).await?;
        let (videos, videos_total) = videos(term, can_view_restricted).await?;
        let (authors, authors_total) = authors(term).await?;
        let (publishers, publishers_total) = publishers(term).await?;
        let (bookers, bookers_total) = bookers(term).await?;
        let (categories, categories_total) = categories(term).await?;
        let (topics, topics_total) = topics(term).await?;
        let (series, series_total) = series(term).await?;
        let (collections, collections_total) = collections(term).await?;
        let (tags, tags_total) = tags(term).await?;
        let (languages, languages_total) = languages(term).await?;
        let (shelves, shelves_total) = shelves(term).await?;
        let (comments, comments_total) = comments(term, &user, can_view_restricted).await?;
        let (notes, notes_total) = notes(term, &user, can_view_restricted).await?;
        let (activities, activities_total) = if user.can_view_audit_logs() {
            activities(term).await?
        } else {
            (Vec::new(), 0)
        };
        let (deletions, deletions_total) = if user.can_view_audit_logs() {
            deletions(term).await?
        } else {
            (Vec::new(), 0)
        };

        (
            SearchResults {
                books,
                manuscripts,
                audios,
                videos,
                authors,
                publishers,
                bookers,
                categories,
                topics,
                series,
                collections,
                tags,
                languages,
                shelves,
                comments,
                notes,
                activities,
                deletions,
            },
            SearchTotals {
                books: books_total,
                manuscripts: manuscripts_total,
                audios: audios_total,
                videos: videos_total,
                authors: authors_total,
                publishers: publishers_total,
                bookers: bookers_total,
                categories: categories_total,
                topics: topics_total,
                series: series_total,
                collections: collections_total,
                tags: tags_total,
                languages: languages_total,
                shelves: shelves_total,
                comments: comments_total,
                notes: notes_total,
                activities: activities_total,
                deletions: deletions_total,
            },
        )
    };

    Ok(inertia::render(
        "Search/Index",
        props! {
            term => term,
            validation_error,
            results,
            totals,
        },
    ))
}

async fn books(term: &str, can_view_restricted: bool) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let mut query = Book::query().filter(Book::is_visible() & Book::title.contains(term));
    if !can_view_restricted {
        query = query.filter(Book::is_restricted.eq(false));
    }
    let total = query.count().await?;
    let items = query
        .order_by(Book::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|book| SearchHit {
            id: book.id,
            title: book.title,
        })
        .collect();
    Ok((items, total))
}

async fn manuscripts(term: &str, can_view_restricted: bool) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let mut query = Manuscript::query().filter(Manuscript::is_visible() & Manuscript::title.contains(term));
    if !can_view_restricted {
        query = query.filter(Manuscript::is_restricted.eq(false));
    }
    let total = query.count().await?;
    let items = query
        .order_by(Manuscript::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|manuscript| SearchHit {
            id: manuscript.id,
            title: manuscript.title,
        })
        .collect();
    Ok((items, total))
}

async fn audios(term: &str, can_view_restricted: bool) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let mut query = Audio::query().filter(Audio::is_visible() & Audio::title.contains(term));
    if !can_view_restricted {
        query = query.filter(Audio::is_restricted.eq(false));
    }
    let total = query.count().await?;
    let items = query
        .order_by(Audio::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|audio| SearchHit {
            id: audio.id,
            title: audio.title,
        })
        .collect();
    Ok((items, total))
}

async fn videos(term: &str, can_view_restricted: bool) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let mut query = Video::query().filter(Video::is_visible() & Video::title.contains(term));
    if !can_view_restricted {
        query = query.filter(Video::is_restricted.eq(false));
    }
    let total = query.count().await?;
    let items = query
        .order_by(Video::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|video| SearchHit {
            id: video.id,
            title: video.title,
        })
        .collect();
    Ok((items, total))
}

async fn authors(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Author::query().filter(Author::is_visible() & Author::full_name.contains(term));
    let total = query.count().await?;
    let items = query
        .order_by(Author::full_name)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|author| SearchHit {
            id: author.id,
            title: author.full_name,
        })
        .collect();
    Ok((items, total))
}

async fn publishers(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Publisher::query().filter(Publisher::is_visible() & Publisher::name.contains(term));
    let total = query.count().await?;
    let items = query
        .order_by(Publisher::name)
        .order_by(Publisher::id)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|publisher| SearchHit {
            id: publisher.id,
            title: publisher.name,
        })
        .collect();
    Ok((items, total))
}

async fn bookers(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Booker::query().filter(
        Booker::is_visible()
            & (Booker::name.contains(term) | Booker::full_name.contains(term) | Booker::country.contains(term)),
    );
    let total = query.count().await?;
    let items = query
        .order_by(Booker::name)
        .order_by(Booker::id)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|booker| SearchHit {
            id: booker.id,
            title: booker.name,
        })
        .collect();
    Ok((items, total))
}

async fn categories(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Category::query()
        .filter(Category::is_visible() & (Category::name.contains(term) | Category::description.contains(term)));
    let total = query.count().await?;
    let items = query
        .order_by(Category::order_index)
        .order_by(Category::name)
        .order_by(Category::id)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|category| SearchHit {
            id: category.id,
            title: category.name,
        })
        .collect();
    Ok((items, total))
}

async fn topics(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query =
        Topic::query().filter(Topic::is_visible() & (Topic::name.contains(term) | Topic::description.contains(term)));
    let total = query.count().await?;
    let items = query
        .order_by(Topic::name)
        .order_by(Topic::id)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|topic| SearchHit {
            id: topic.id,
            title: topic.name,
        })
        .collect();
    Ok((items, total))
}

async fn series(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Series::query().filter(Series::is_visible() & Series::title.contains(term));
    let total = query.count().await?;
    let items = query
        .order_by(Series::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|series| SearchHit {
            id: series.id,
            title: series.title,
        })
        .collect();
    Ok((items, total))
}

async fn collections(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Collection::query()
        .filter(Collection::is_visible() & (Collection::name.contains(term) | Collection::description.contains(term)));
    let total = query.count().await?;
    let items = query
        .order_by(Collection::name)
        .order_by(Collection::id)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|collection| SearchHit {
            id: collection.id,
            title: collection.name,
        })
        .collect();
    Ok((items, total))
}

async fn tags(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Tag::query().filter(Tag::name.contains(term) | Tag::tag_type.contains(term));
    let total = query.count().await?;
    let items = query
        .order_by(Tag::name)
        .order_by(Tag::id)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|tag| SearchHit {
            id: tag.id,
            title: tag.name,
        })
        .collect();
    Ok((items, total))
}

async fn languages(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Language::query().filter(
        Language::name_arabic.contains(term) | Language::name_native.contains(term) | Language::code.contains(term),
    );
    let total = query.count().await?;
    let items = query
        .order_by(Language::name_arabic)
        .order_by(Language::id)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|language| SearchHit {
            id: language.id,
            title: language.name_arabic,
        })
        .collect();
    Ok((items, total))
}

async fn shelves(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Shelf::query()
        .filter(Shelf::name.contains(term) | Shelf::library_name.contains(term) | Shelf::shelf_number.contains(term));
    let total = query.count().await?;
    let items = query
        .order_by(Shelf::name)
        .order_by(Shelf::id)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|shelf| SearchHit {
            id: shelf.id,
            title: shelf.name,
        })
        .collect();
    Ok((items, total))
}

async fn comments(term: &str, user: &User, can_view_restricted: bool) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let mut query = Comment::query().filter(Comment::is_visible() & Comment::content.contains(term));
    if !user.is_super_admin() {
        query = query.filter(
            Comment::is_internal.eq(false)
                & (Comment::status.eq(CommentStatus::Approved) | Comment::user_id.eq(user.id)),
        );
    }
    if !can_view_restricted {
        for (entity_type, ids) in restricted_entities().await? {
            query = query.filter(!(Comment::entity_type.eq(entity_type) & Comment::entity_id.is_in(ids)));
        }
    }
    let total = query.count().await?;
    let items = query
        .order_by(Comment::created_at.desc())
        .order_by(Comment::id.desc())
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|comment| SearchHit {
            id: comment.id,
            title: excerpt(&comment.content, 80),
        })
        .collect();
    Ok((items, total))
}

async fn notes(term: &str, user: &User, can_view_restricted: bool) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let mut query =
        Note::query().filter(Note::is_visible() & (Note::content.contains(term) | Note::highlight_text.contains(term)));
    if !user.is_super_admin() {
        query = query.filter(Note::is_private.eq(false) | Note::user_id.eq(user.id));
    }
    if !can_view_restricted {
        for (entity_type, ids) in restricted_entities().await? {
            query = query.filter(!(Note::entity_type.eq(entity_type) & Note::entity_id.is_in(ids)));
        }
    }
    let total = query.count().await?;
    let items = query
        .order_by(Note::created_at.desc())
        .order_by(Note::id.desc())
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|note| {
            let title = note
                .title
                .filter(|title| !title.trim().is_empty())
                .unwrap_or_else(|| excerpt(&note.content, 80));
            SearchHit { id: note.id, title }
        })
        .collect();
    Ok((items, total))
}

async fn activities(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Activity::query()
        .filter(Activity::description.contains(term) | Activity::user.exists_where(User::name.contains(term)));
    let total = query.count().await?;
    let items = query
        .order_by(Activity::created_at.desc())
        .order_by(Activity::id.desc())
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|activity| {
            let title = activity.description.unwrap_or(activity.activity_type);
            SearchHit { id: activity.id, title }
        })
        .collect();
    Ok((items, total))
}

async fn deletions(term: &str) -> laravel::Result<(Vec<SearchHit>, u64)> {
    let query = Deletion::query()
        .filter(Deletion::reason.contains(term) | Deletion::user.exists_where(User::name.contains(term)));
    let total = query.count().await?;
    let items = query
        .order_by(Deletion::deleted_at.desc())
        .order_by(Deletion::id.desc())
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|deletion| {
            let title = deletion
                .reason
                .filter(|reason| !reason.trim().is_empty())
                .unwrap_or_else(|| "سجل محذوف".to_owned());
            SearchHit { id: deletion.id, title }
        })
        .collect();
    Ok((items, total))
}

async fn restricted_entities() -> laravel::Result<Vec<(MorphType<InteractionEntity>, Vec<Uuid>)>> {
    let groups = [
        (
            "book",
            Book::query()
                .filter(Book::is_restricted.eq(true))
                .pluck(Book::id)
                .await?,
        ),
        (
            "manuscript",
            Manuscript::query()
                .filter(Manuscript::is_restricted.eq(true))
                .pluck(Manuscript::id)
                .await?,
        ),
        (
            "audio",
            Audio::query()
                .filter(Audio::is_restricted.eq(true))
                .pluck(Audio::id)
                .await?,
        ),
        (
            "video",
            Video::query()
                .filter(Video::is_restricted.eq(true))
                .pluck(Video::id)
                .await?,
        ),
    ];

    let mut hidden = Vec::new();
    for (name, ids) in groups {
        if ids.is_empty() {
            continue;
        }
        if let Some(entity_type) = MorphType::<InteractionEntity>::parse(name) {
            hidden.push((entity_type, ids));
        }
    }

    Ok(hidden)
}

fn excerpt(text: &str, max_chars: usize) -> String {
    let normalized = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut chars = normalized.chars();
    let excerpt: String = chars.by_ref().take(max_chars).collect();

    if chars.next().is_some() {
        format!("{excerpt}…")
    } else {
        excerpt
    }
}
