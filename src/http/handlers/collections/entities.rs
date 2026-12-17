use laravel::model::{joined, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Valid, invalid};

use crate::http::handlers::collections;
use crate::models::{Audio, Book, Collectable, Collection, Manuscript, UserPolicy, Video};

#[laravel::input]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct AttachEntity {
    #[validate(required, one_of("book", "manuscript", "audio", "video"))]
    pub entity_type: String,
    #[validate(required)]
    pub entity_id: Uuid,
}

pub async fn store(mut collection: Collection, Valid(input): Valid<AttachEntity>) -> laravel::Result<Redirect> {
    super::ensure_visible(&collection)?;

    let order_column = collection.items_count + 1;

    let attached = match input.entity_type.as_str() {
        "book" => {
            let Some(book) = Book::query()
                .filter(Book::is_visible() & Book::id.eq(input.entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if collection.books().find(book.id).await?.is_some() {
                false
            } else {
                collection
                    .books()
                    .attach((
                        &book,
                        joined!(Collectable {
                            order_column,
                            added_at: laravel::now(),
                        }),
                    ))
                    .await?;
                true
            }
        }
        "manuscript" => {
            let Some(manuscript) = Manuscript::query()
                .filter(Manuscript::is_visible() & Manuscript::id.eq(input.entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if collection.manuscripts().find(manuscript.id).await?.is_some() {
                false
            } else {
                collection
                    .manuscripts()
                    .attach((
                        &manuscript,
                        joined!(Collectable {
                            order_column,
                            added_at: laravel::now(),
                        }),
                    ))
                    .await?;
                true
            }
        }
        "audio" => {
            let Some(audio) = Audio::query()
                .filter(Audio::is_visible() & Audio::id.eq(input.entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if collection.audios().find(audio.id).await?.is_some() {
                false
            } else {
                collection
                    .audios()
                    .attach((
                        &audio,
                        joined!(Collectable {
                            order_column,
                            added_at: laravel::now(),
                        }),
                    ))
                    .await?;
                true
            }
        }
        "video" => {
            let Some(video) = Video::query()
                .filter(Video::is_visible() & Video::id.eq(input.entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if collection.videos().find(video.id).await?.is_some() {
                false
            } else {
                collection
                    .videos()
                    .attach((
                        &video,
                        joined!(Collectable {
                            order_column,
                            added_at: laravel::now(),
                        }),
                    ))
                    .await?;
                true
            }
        }
        _ => unreachable!("the entity type is validated against the four supported kinds"),
    };

    if attached {
        update!(collection { items_count += 1 }).await?;
    }

    Ok(redirect!(collections::show, &collection).with("status", "تمت إضافة العنصر إلى المجموعة بنجاح"))
}
