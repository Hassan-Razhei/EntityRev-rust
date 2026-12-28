use std::collections::HashSet;

use laravel::str::Uuid;
use serde::Serialize;

use crate::models::{Audio, Author, Book, Category, ContentNode, InteractionEntity, Manuscript, Series, Video};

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

pub async fn book_options(can_view_restricted: bool) -> laravel::Result<Vec<SelectOption>> {
    let mut query = Book::query().filter(Book::is_visible());
    if !can_view_restricted {
        query = query.filter(Book::is_restricted.eq(false));
    }
    let books = query.order_by(Book::title).get().await?;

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

pub async fn audio_options(can_view_restricted: bool) -> laravel::Result<Vec<SelectOption>> {
    let mut query = Audio::query().filter(Audio::is_visible());
    if !can_view_restricted {
        query = query.filter(Audio::is_restricted.eq(false));
    }
    let audios = query.order_by(Audio::title).get().await?;

    Ok(audios
        .into_iter()
        .map(|audio| SelectOption {
            id: audio.id,
            label: audio.title,
        })
        .collect())
}

pub async fn video_options(can_view_restricted: bool) -> laravel::Result<Vec<SelectOption>> {
    let mut query = Video::query().filter(Video::is_visible());
    if !can_view_restricted {
        query = query.filter(Video::is_restricted.eq(false));
    }
    let videos = query.order_by(Video::title).get().await?;

    Ok(videos
        .into_iter()
        .map(|video| SelectOption {
            id: video.id,
            label: video.title,
        })
        .collect())
}

/// A selectable polymorphic target for a comment or note.
#[derive(Serialize)]
pub struct EntityOption {
    pub entity_type: &'static str,
    pub entity_type_label: &'static str,
    pub id: Uuid,
    pub label: String,
}

/// Every visible content entity that can be attached to a series or collection.
pub async fn content_entity_options(can_view_restricted: bool) -> laravel::Result<Vec<EntityOption>> {
    let mut options = Vec::new();

    let mut books_query = Book::query().filter(Book::is_visible());
    let mut manuscripts_query = Manuscript::query().filter(Manuscript::is_visible());
    let mut audios_query = Audio::query().filter(Audio::is_visible());
    let mut videos_query = Video::query().filter(Video::is_visible());
    if !can_view_restricted {
        books_query = books_query.filter(Book::is_restricted.eq(false));
        manuscripts_query = manuscripts_query.filter(Manuscript::is_restricted.eq(false));
        audios_query = audios_query.filter(Audio::is_restricted.eq(false));
        videos_query = videos_query.filter(Video::is_restricted.eq(false));
    }

    for book in books_query.order_by(Book::title).get().await? {
        options.push(EntityOption {
            entity_type: "book",
            entity_type_label: InteractionEntity::type_label("book"),
            id: book.id,
            label: book.title,
        });
    }

    for manuscript in manuscripts_query.order_by(Manuscript::title).get().await? {
        options.push(EntityOption {
            entity_type: "manuscript",
            entity_type_label: InteractionEntity::type_label("manuscript"),
            id: manuscript.id,
            label: manuscript.title,
        });
    }

    for audio in audios_query.order_by(Audio::title).get().await? {
        options.push(EntityOption {
            entity_type: "audio",
            entity_type_label: InteractionEntity::type_label("audio"),
            id: audio.id,
            label: audio.title,
        });
    }

    for video in videos_query.order_by(Video::title).get().await? {
        options.push(EntityOption {
            entity_type: "video",
            entity_type_label: InteractionEntity::type_label("video"),
            id: video.id,
            label: video.title,
        });
    }

    Ok(options)
}

/// Every visible entity an interaction may point at, grouped by type.
pub async fn entity_options(can_view_restricted: bool) -> laravel::Result<Vec<EntityOption>> {
    let mut options = content_entity_options(can_view_restricted).await?;

    let restricted = if can_view_restricted {
        None
    } else {
        let mut restricted = std::collections::HashMap::new();
        restricted.insert(
            "book",
            Book::query()
                .filter(Book::is_restricted.eq(true))
                .pluck(Book::id)
                .await?
                .into_iter()
                .collect::<HashSet<_>>(),
        );
        restricted.insert(
            "manuscript",
            Manuscript::query()
                .filter(Manuscript::is_restricted.eq(true))
                .pluck(Manuscript::id)
                .await?
                .into_iter()
                .collect::<HashSet<_>>(),
        );
        restricted.insert(
            "audio",
            Audio::query()
                .filter(Audio::is_restricted.eq(true))
                .pluck(Audio::id)
                .await?
                .into_iter()
                .collect::<HashSet<_>>(),
        );
        restricted.insert(
            "video",
            Video::query()
                .filter(Video::is_restricted.eq(true))
                .pluck(Video::id)
                .await?
                .into_iter()
                .collect::<HashSet<_>>(),
        );
        Some(restricted)
    };

    for node in ContentNode::query()
        .filter(ContentNode::is_visible())
        .order_by(ContentNode::title)
        .get()
        .await?
    {
        if let Some(restricted) = &restricted
            && restricted
                .get(node.entity_type.value())
                .is_some_and(|ids| ids.contains(&node.entity_id))
        {
            continue;
        }

        options.push(EntityOption {
            entity_type: "content_node",
            entity_type_label: InteractionEntity::type_label("content_node"),
            id: node.id,
            label: format!("{} ({})", node.title, node.node_type.label()),
        });
    }

    Ok(options)
}
