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

pub async fn show(_user: Authenticated<User>, Query(filters): Query<SearchFilters>) -> laravel::Result<Page> {
    let term = filters.q.trim();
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
            books: books(term).await?,
            manuscripts: manuscripts(term).await?,
            audios: audios(term).await?,
            videos: videos(term).await?,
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

async fn books(term: &str) -> laravel::Result<Vec<SearchHit>> {
    Ok(Book::query()
        .filter(Book::is_visible() & Book::title.contains(term))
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

async fn manuscripts(term: &str) -> laravel::Result<Vec<SearchHit>> {
    Ok(Manuscript::query()
        .filter(Manuscript::is_visible() & Manuscript::title.contains(term))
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

async fn audios(term: &str) -> laravel::Result<Vec<SearchHit>> {
    Ok(Audio::query()
        .filter(Audio::is_visible() & Audio::title.contains(term))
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

async fn videos(term: &str) -> laravel::Result<Vec<SearchHit>> {
    Ok(Video::query()
        .filter(Video::is_visible() & Video::title.contains(term))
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
