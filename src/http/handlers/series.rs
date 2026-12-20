use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid};
use serde::Serialize;

use crate::http::handlers::options::{author_options, content_entity_options};
use crate::models::{Audio, Author, Book, Manuscript, Series, User, UserPolicy, Video};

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
    series
        .load((
            Series::author,
            Series::books.query(|books| books.filter(Book::is_visible())),
            Series::manuscripts.query(|manuscripts| manuscripts.filter(Manuscript::is_visible())),
            Series::audios.query(|audios| audios.filter(Audio::is_visible())),
            Series::videos.query(|videos| videos.filter(Video::is_visible())),
        ))
        .await?;

    Ok(inertia::render(
        "Series/Show",
        props! {
            series,
            entities => content_entity_options().await?,
        },
    ))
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

pub mod entities;

fn ensure_visible(series: &Series) -> laravel::Result<()> {
    if series.deleted_at.is_some() {
        laravel::abort!(404, "السلسلة غير موجودة.");
    }

    Ok(())
}
