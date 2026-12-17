use laravel::model::{joined, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Valid, invalid};

use crate::http::handlers::series;
use crate::models::{Audio, Book, Manuscript, Seriable, Series, UserPolicy, Video};

#[laravel::input]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct AttachEntity {
    #[validate(required, one_of("book", "manuscript", "audio", "video"))]
    pub entity_type: String,
    #[validate(required)]
    pub entity_id: Uuid,
    #[validate(min_value(0))]
    pub position: Option<i32>,
}

pub async fn store(mut series: Series, Valid(input): Valid<AttachEntity>) -> laravel::Result<Redirect> {
    super::ensure_visible(&series)?;

    let position = input.position.unwrap_or(series.items_count + 1);

    let attached = match input.entity_type.as_str() {
        "book" => {
            let Some(book) = Book::query()
                .filter(Book::is_visible() & Book::id.eq(input.entity_id))
                .first()
                .await?
            else {
                invalid!(entity_id => "الكيان المحدد غير موجود.");
            };
            if series.books().find(book.id).await?.is_some() {
                false
            } else {
                series.books().attach((&book, joined!(Seriable { position }))).await?;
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
            if series.manuscripts().find(manuscript.id).await?.is_some() {
                false
            } else {
                series
                    .manuscripts()
                    .attach((&manuscript, joined!(Seriable { position })))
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
            if series.audios().find(audio.id).await?.is_some() {
                false
            } else {
                series.audios().attach((&audio, joined!(Seriable { position }))).await?;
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
            if series.videos().find(video.id).await?.is_some() {
                false
            } else {
                series.videos().attach((&video, joined!(Seriable { position }))).await?;
                true
            }
        }
        _ => unreachable!("the entity type is validated against the four supported kinds"),
    };

    if attached {
        update!(series { items_count += 1 }).await?;
    }

    Ok(redirect!(series::show, &series).with("status", "تمت إضافة العنصر إلى السلسلة بنجاح"))
}
