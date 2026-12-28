use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::str::Uuid;
use serde::Serialize;

use crate::models::{Audio, Author, Book, Manuscript, Series, User, Video};

#[laravel::query]
#[derive(Serialize)]
pub struct SearchFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
}

/// One matching record, trimmed to what the results list shows.
#[derive(Serialize)]
pub struct SearchHit {
    pub id: Uuid,
    pub title: String,
}

/// The first few matches of every searchable kind.
#[derive(Serialize)]
pub struct SearchResults {
    pub books: Vec<SearchHit>,
    pub manuscripts: Vec<SearchHit>,
    pub audios: Vec<SearchHit>,
    pub videos: Vec<SearchHit>,
    pub authors: Vec<SearchHit>,
    pub series: Vec<SearchHit>,
}

pub async fn show(user: Authenticated<User>, Query(filters): Query<SearchFilters>) -> laravel::Result<Page> {
    let term = filters.q.trim();
    let can_view_restricted = user.can_view_restricted();
    let results = if term.is_empty() {
        SearchResults {
            books: Vec::new(),
            manuscripts: Vec::new(),
            audios: Vec::new(),
            videos: Vec::new(),
            authors: Vec::new(),
            series: Vec::new(),
        }
    } else {
        SearchResults {
            books: books(term, can_view_restricted).await?,
            manuscripts: manuscripts(term, can_view_restricted).await?,
            audios: audios(term, can_view_restricted).await?,
            videos: videos(term, can_view_restricted).await?,
            authors: authors(term).await?,
            series: series(term).await?,
        }
    };

    Ok(inertia::render(
        "Search/Index",
        props! {
            term => term,
            results,
        },
    ))
}

async fn books(term: &str, can_view_restricted: bool) -> laravel::Result<Vec<SearchHit>> {
    let mut query = Book::query().filter(Book::is_visible() & Book::title.contains(term));
    if !can_view_restricted {
        query = query.filter(Book::is_restricted.eq(false));
    }
    Ok(query
        .order_by(Book::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|book| SearchHit {
            id: book.id,
            title: book.title,
        })
        .collect())
}

async fn manuscripts(term: &str, can_view_restricted: bool) -> laravel::Result<Vec<SearchHit>> {
    let mut query = Manuscript::query().filter(Manuscript::is_visible() & Manuscript::title.contains(term));
    if !can_view_restricted {
        query = query.filter(Manuscript::is_restricted.eq(false));
    }
    Ok(query
        .order_by(Manuscript::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|manuscript| SearchHit {
            id: manuscript.id,
            title: manuscript.title,
        })
        .collect())
}

async fn audios(term: &str, can_view_restricted: bool) -> laravel::Result<Vec<SearchHit>> {
    let mut query = Audio::query().filter(Audio::is_visible() & Audio::title.contains(term));
    if !can_view_restricted {
        query = query.filter(Audio::is_restricted.eq(false));
    }
    Ok(query
        .order_by(Audio::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|audio| SearchHit {
            id: audio.id,
            title: audio.title,
        })
        .collect())
}

async fn videos(term: &str, can_view_restricted: bool) -> laravel::Result<Vec<SearchHit>> {
    let mut query = Video::query().filter(Video::is_visible() & Video::title.contains(term));
    if !can_view_restricted {
        query = query.filter(Video::is_restricted.eq(false));
    }
    Ok(query
        .order_by(Video::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|video| SearchHit {
            id: video.id,
            title: video.title,
        })
        .collect())
}

async fn authors(term: &str) -> laravel::Result<Vec<SearchHit>> {
    Ok(Author::query()
        .filter(Author::is_visible() & Author::full_name.contains(term))
        .order_by(Author::full_name)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|author| SearchHit {
            id: author.id,
            title: author.full_name,
        })
        .collect())
}

async fn series(term: &str) -> laravel::Result<Vec<SearchHit>> {
    Ok(Series::query()
        .filter(Series::is_visible() & Series::title.contains(term))
        .order_by(Series::title)
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(|series| SearchHit {
            id: series.id,
            title: series.title,
        })
        .collect())
}
