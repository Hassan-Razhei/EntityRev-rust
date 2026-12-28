use laravel::auth::Authenticated;
use laravel::model::{joined, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Valid, invalid};
use serde::Serialize;

use crate::models::{Audio, Book, Collectable, Collection, Manuscript, User, UserPolicy, Video};

#[laravel::input]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct AttachEntity {
    #[validate(required, one_of("book", "manuscript", "audio", "video"))]
    pub entity_type: String,
    #[validate(required)]
    pub entity_id: Uuid,
}

#[derive(Serialize)]
pub struct AttachResponse {
    pub success: bool,
    pub entity_id: Uuid,
    pub collection_id: Uuid,
    pub message: &'static str,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    mut collection: Collection,
    Valid(input): Valid<AttachEntity>,
) -> laravel::Result<Json<AttachResponse>> {
    super::ensure_visible(&collection)?;

    let entity_id = input.entity_id;
    let order_column = collection.items_count + 1;

    let attached = match input.entity_type.as_str() {
        "book" => {
            let Some(book) = Book::query()
                .filter(Book::is_visible() & Book::id.eq(entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if book.is_restricted && !user.can_view_restricted() {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            }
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
                .filter(Manuscript::is_visible() & Manuscript::id.eq(entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if manuscript.is_restricted && !user.can_view_restricted() {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            }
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
                .filter(Audio::is_visible() & Audio::id.eq(entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if audio.is_restricted && !user.can_view_restricted() {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            }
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
                .filter(Video::is_visible() & Video::id.eq(entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if video.is_restricted && !user.can_view_restricted() {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            }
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

    let message = if attached {
        update!(collection { items_count += 1 }).await?;
        "تمت إضافة العنصر إلى المجموعة بنجاح"
    } else {
        "العنصر مضاف إلى المجموعة مسبقاً."
    };

    Ok(Json(AttachResponse {
        success: true,
        entity_id,
        collection_id: collection.id,
        message,
    }))
}
