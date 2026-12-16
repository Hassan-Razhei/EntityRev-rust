use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid};
use serde::Serialize;

use crate::http::handlers::options::status_options;
use crate::models::{Booker, BookerType, User, UserPolicy};

#[laravel::query]
#[derive(Serialize)]
pub struct BookerFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
    pub booker_type: Option<BookerType>,
}

pub async fn index(Query(filters): Query<BookerFilters>) -> laravel::Result<Page> {
    let mut query = Booker::query().filter(Booker::is_visible()).with_count((
        Booker::books,
        Booker::manuscripts,
        Booker::audios,
        Booker::videos,
    ));

    if !filters.q.is_empty() {
        query = query.filter(
            Booker::name.contains(&filters.q)
                | Booker::full_name.contains(&filters.q)
                | Booker::country.contains(&filters.q),
        );
    }

    if let Some(booker_type) = filters.booker_type {
        query = query.filter(Booker::booker_type.eq(booker_type));
    }

    let bookers = query.order_by(Booker::name).order_by(Booker::id).paginate(12).await?;

    Ok(inertia::render("Bookers/Index", props! { bookers, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render(
        "Bookers/Create",
        props! { types => status_options(BookerType::ALL, BookerType::label) },
    ))
}

#[laravel::input(fills = Booker)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewBooker {
    #[validate(required, max_length(255))]
    pub name: String,
    #[validate(max_length(500))]
    pub full_name: Option<String>,
    #[validate(max_length(255), unique(Booker::canonical_urn))]
    pub canonical_urn: Option<String>,
    #[serde(default)]
    pub booker_type: BookerType,
    #[validate(min_value(1), max_value(1500))]
    pub death_hijri_year: Option<i32>,
    #[validate(max_length(100))]
    pub country: Option<String>,
    pub bio: Option<String>,
}

pub async fn store(Valid(input): Valid<NewBooker>) -> laravel::Result<Redirect> {
    let slug = Booker::unique_slug(&input.name).await?;
    let booker = create!(Booker { slug, ..input }).await?;

    Ok(redirect!(show, &booker).with("status", "تم إضافة المساهم بنجاح"))
}

pub async fn show(booker: Booker) -> laravel::Result<Page> {
    ensure_visible(&booker)?;

    let booker = Booker::query()
        .with_count((Booker::books, Booker::manuscripts, Booker::audios, Booker::videos))
        .find_or_fail(booker.id)
        .await?;

    Ok(inertia::render("Bookers/Show", props! { booker }))
}

pub async fn edit(user: Authenticated<User>, booker: Booker) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&booker)?;

    Ok(inertia::render(
        "Bookers/Edit",
        props! { booker, types => status_options(BookerType::ALL, BookerType::label) },
    ))
}

#[laravel::input(fills = Booker)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateBooker {
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    #[validate(max_length(500))]
    pub full_name: Sometimes<Option<String>>,
    #[validate(max_length(255), unique(Booker::canonical_urn, ignore = route("booker")))]
    pub canonical_urn: Sometimes<Option<String>>,
    pub booker_type: Sometimes<BookerType>,
    #[validate(min_value(1), max_value(1500))]
    pub death_hijri_year: Sometimes<Option<i32>>,
    #[validate(max_length(100))]
    pub country: Sometimes<Option<String>>,
    pub bio: Sometimes<Option<String>>,
}

pub async fn update(mut booker: Booker, Valid(input): Valid<UpdateBooker>) -> laravel::Result<Redirect> {
    ensure_visible(&booker)?;

    update!(booker { ..input }).await?;

    Ok(redirect!(show, &booker).with("status", "تم تحديث بيانات المساهم بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut booker: Booker) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&booker)?;

    update!(booker {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف المساهم بنجاح"))
}

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn bulk_destroy(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    update!(Booker::query().filter(Booker::id.is_in(&input.ids) & Booker::is_visible()) {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف المساهمين المحددين بنجاح"))
}

fn ensure_visible(booker: &Booker) -> laravel::Result<()> {
    if booker.deleted_at.is_some() {
        laravel::abort!(404, "المساهم غير موجود.");
    }

    Ok(())
}
