use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, joined, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid, invalid};
use serde::Serialize;

use crate::http::handlers::options::author_options;
use crate::models::{Audio, Author, Book, Manuscript, Seriable, Series, User, UserPolicy, Video};

#[laravel::query]
#[derive(Serialize)]
pub struct SeriesFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
}

pub async fn index(Query(filters): Query<SeriesFilters>) -> laravel::Result<Page> {
    let mut query = Series::query().filter(Series::is_visible()).with(Series::author);

    if !filters.q.is_empty() {
        query = query.filter(Series::title.contains(&filters.q) | Series::description.contains(&filters.q));
    }

    let series = query
        .order_by(Series::order_column)
        .order_by(Series::title)
        .paginate(15)
        .await?;

    Ok(inertia::render("Series/Index", props! { series, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render(
        "Series/Create",
        props! { authors => author_options().await? },
    ))
}

#[laravel::input(fills = Series)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewSeries {
    #[validate(required, max_length(255))]
    pub title: String,
    pub description: Option<String>,
    #[validate(exists(Author::id))]
    pub author_id: Option<Uuid>,
    #[serde(default)]
    #[validate(min_value(0))]
    pub order_column: i32,
}

pub async fn store(Valid(input): Valid<NewSeries>) -> laravel::Result<Redirect> {
    let slug = Series::unique_slug(&input.title).await?;
    let series = create!(Series {
        slug: Some(slug),
        ..input
    })
    .await?;

    Ok(redirect!(show, &series).with("status", "تم إنشاء السلسلة بنجاح"))
}

pub async fn show(mut series: Series) -> laravel::Result<Page> {
    ensure_visible(&series)?;
    series.load(Series::author).await?;

    Ok(inertia::render("Series/Show", props! { series }))
}

pub async fn edit(user: Authenticated<User>, mut series: Series) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&series)?;
    series.load(Series::author).await?;

    Ok(inertia::render(
        "Series/Edit",
        props! { series, authors => author_options().await? },
    ))
}

#[laravel::input(fills = Series)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateSeries {
    #[validate(required, max_length(255))]
    pub title: Sometimes<String>,
    pub description: Sometimes<Option<String>>,
    #[validate(exists(Author::id))]
    pub author_id: Sometimes<Option<Uuid>>,
    #[validate(min_value(0))]
    pub order_column: Sometimes<i32>,
}

pub async fn update(mut series: Series, Valid(input): Valid<UpdateSeries>) -> laravel::Result<Redirect> {
    ensure_visible(&series)?;

    update!(series { ..input }).await?;

    Ok(redirect!(show, &series).with("status", "تم تحديث السلسلة بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut series: Series) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&series)?;

    update!(series {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف السلسلة بنجاح"))
}

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn bulk_destroy(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    update!(Series::query().filter(Series::id.is_in(&input.ids) & Series::is_visible()) {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف السلاسل المحددة بنجاح"))
}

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

pub async fn attach_entity(mut series: Series, Valid(input): Valid<AttachEntity>) -> laravel::Result<Redirect> {
    ensure_visible(&series)?;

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

    Ok(redirect!(show, &series).with("status", "تمت إضافة العنصر إلى السلسلة بنجاح"))
}

fn ensure_visible(series: &Series) -> laravel::Result<()> {
    if series.deleted_at.is_some() {
        laravel::abort!(404, "السلسلة غير موجودة.");
    }

    Ok(())
}
