use laravel::str::Uuid;
use serde::Serialize;

use crate::models::{Audio, Author, Book, Category, Series};

/// A labelled choice for a select input.
#[derive(Serialize)]
pub struct SelectOption {
    pub id: Uuid,
    pub label: String,
}

/// A labelled enum choice for a status select.
#[derive(Serialize)]
pub struct StatusOption<T> {
    pub value: T,
    pub label: &'static str,
}

/// Pair every status with its Arabic label.
pub fn status_options<T: Copy>(
    all: impl IntoIterator<Item = T>,
    label: impl Fn(T) -> &'static str,
) -> Vec<StatusOption<T>> {
    all.into_iter()
        .map(|value| StatusOption {
            value,
            label: label(value),
        })
        .collect()
}

pub async fn author_options() -> laravel::Result<Vec<SelectOption>> {
    let authors = Author::query()
        .filter(Author::is_visible())
        .order_by(Author::full_name)
        .get()
        .await?;

    Ok(authors
        .into_iter()
        .map(|author| SelectOption {
            id: author.id,
            label: author.full_name,
        })
        .collect())
}

pub async fn category_options() -> laravel::Result<Vec<SelectOption>> {
    let categories = Category::query()
        .filter(Category::is_visible())
        .order_by(Category::name)
        .get()
        .await?;

    Ok(categories
        .into_iter()
        .map(|category| SelectOption {
            id: category.id,
            label: category.name,
        })
        .collect())
}

pub async fn book_options() -> laravel::Result<Vec<SelectOption>> {
    let books = Book::query()
        .filter(Book::is_visible())
        .order_by(Book::title)
        .get()
        .await?;

    Ok(books
        .into_iter()
        .map(|book| SelectOption {
            id: book.id,
            label: book.title,
        })
        .collect())
}

pub async fn series_options() -> laravel::Result<Vec<SelectOption>> {
    let series = Series::query()
        .filter(Series::is_visible())
        .order_by(Series::title)
        .get()
        .await?;

    Ok(series
        .into_iter()
        .map(|series| SelectOption {
            id: series.id,
            label: series.title,
        })
        .collect())
}

pub async fn audio_options() -> laravel::Result<Vec<SelectOption>> {
    let audios = Audio::query()
        .filter(Audio::is_visible())
        .order_by(Audio::title)
        .get()
        .await?;

    Ok(audios
        .into_iter()
        .map(|audio| SelectOption {
            id: audio.id,
            label: audio.title,
        })
        .collect())
}
