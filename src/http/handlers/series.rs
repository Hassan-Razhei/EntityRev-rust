use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, ValidRequest, invalid};
use serde::Serialize;

use crate::http::handlers::options::{SelectOption, author_options, content_entity_options};
use crate::http::handlers::redirect_to_origin;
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
        props! {
            authors => author_options().await?,
            parents => parent_options(None).await?,
        },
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
    #[validate(exists(Series::id))]
    pub parent_id: Option<Uuid>,
    #[validate(max_length(50))]
    pub kind: Option<String>,
    #[serde(default)]
    #[validate(min_value(0))]
    pub order_column: i32,
}

pub async fn store(valid: ValidRequest<NewSeries>) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    let slug = Series::unique_slug(&input.title).await?;
    let series = create!(Series {
        slug: Some(slug),
        ..input
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(show, &series)).with("status", "تم إنشاء السلسلة بنجاح"))
}

pub async fn show(Authenticated(user): Authenticated<User>, mut series: Series) -> laravel::Result<Page> {
    ensure_visible(&series)?;
    let can_view_restricted = user.can_view_restricted();
    series
        .load((
            Series::author,
            Series::books.query(|books| {
                let mut query = books.filter(Book::is_visible());
                if !can_view_restricted {
                    query = query.filter(Book::is_restricted.eq(false));
                }
                query
            }),
            Series::manuscripts.query(|manuscripts| {
                let mut query = manuscripts.filter(Manuscript::is_visible());
                if !can_view_restricted {
                    query = query.filter(Manuscript::is_restricted.eq(false));
                }
                query
            }),
            Series::audios.query(|audios| {
                let mut query = audios.filter(Audio::is_visible());
                if !can_view_restricted {
                    query = query.filter(Audio::is_restricted.eq(false));
                }
                query
            }),
            Series::videos.query(|videos| {
                let mut query = videos.filter(Video::is_visible());
                if !can_view_restricted {
                    query = query.filter(Video::is_restricted.eq(false));
                }
                query
            }),
        ))
        .await?;

    let parent = match series.parent_id {
        Some(parent_id) => {
            Series::query()
                .filter(Series::id.eq(parent_id) & Series::is_visible())
                .first()
                .await?
        }
        None => None,
    };
    let children = Series::query()
        .filter(Series::parent_id.eq(series.id) & Series::is_visible())
        .order_by(Series::order_column)
        .order_by(Series::title)
        .get()
        .await?;

    Ok(inertia::render(
        "Series/Show",
        props! {
            series,
            parent,
            children,
            entities => content_entity_options(can_view_restricted).await?,
        },
    ))
}

pub async fn edit(user: Authenticated<User>, mut series: Series) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&series)?;
    series.load(Series::author).await?;

    Ok(inertia::render(
        "Series/Edit",
        props! {
            series,
            authors => author_options().await?,
            parents => parent_options(Some(series.id)).await?,
        },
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
    #[validate(exists(Series::id))]
    pub parent_id: Sometimes<Option<Uuid>>,
    #[validate(max_length(50))]
    pub kind: Sometimes<Option<String>>,
    #[validate(min_value(0))]
    pub order_column: Sometimes<i32>,
}

pub async fn update(mut series: Series, valid: ValidRequest<UpdateSeries>) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    ensure_visible(&series)?;

    if let Some(Some(parent_id)) = input.parent_id.present() {
        if *parent_id == series.id {
            invalid!(parent_id => "لا يمكن أن تكون السلسلة تابعة لنفسها.");
        }
        if descends_from(*parent_id, series.id).await? {
            invalid!(parent_id => "لا يمكن نقل السلسلة إلى أحد فروعها.");
        }
    }

    update!(series { ..input }).await?;

    Ok(redirect_to_origin(&request, redirect!(show, &series)).with("status", "تم تحديث السلسلة بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut series: Series, request: Request) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&series)?;

    update!(series {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(index)).with("status", "تم حذف السلسلة بنجاح"))
}

pub mod entities;

fn ensure_visible(series: &Series) -> laravel::Result<()> {
    if series.deleted_at.is_some() {
        laravel::abort!(404, "السلسلة غير موجودة.");
    }

    Ok(())
}

/// Whether `candidate` is `ancestor` itself or one of its descendants.
async fn descends_from(candidate: Uuid, ancestor: Uuid) -> laravel::Result<bool> {
    let mut current = Some(candidate);

    for _ in 0..100 {
        let Some(id) = current else {
            return Ok(false);
        };
        if id == ancestor {
            return Ok(true);
        }

        current = Series::find(id).await?.and_then(|series| series.parent_id);
    }

    // A tree this deep is already broken; refusing the move is the safe answer.
    Ok(true)
}

async fn parent_options(exclude: Option<Uuid>) -> laravel::Result<Vec<SelectOption>> {
    let series = Series::query()
        .filter(Series::is_visible())
        .order_by(Series::title)
        .get()
        .await?;

    let blocked = match exclude {
        Some(id) => {
            let mut blocked = Vec::new();
            let mut queue = vec![id];

            while let Some(current) = queue.pop() {
                if blocked.contains(&current) {
                    continue;
                }
                blocked.push(current);
                for candidate in &series {
                    if candidate.parent_id == Some(current) {
                        queue.push(candidate.id);
                    }
                }
            }

            blocked
        }
        None => Vec::new(),
    };

    Ok(series
        .into_iter()
        .filter(|candidate| !blocked.contains(&candidate.id))
        .map(|series| SelectOption {
            id: series.id,
            label: series.title,
        })
        .collect())
}
