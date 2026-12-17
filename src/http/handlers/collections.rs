use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{Sometimes, Valid};
use serde::Serialize;

use crate::models::{Collection, User, UserPolicy};

#[laravel::query]
#[derive(Serialize)]
pub struct CollectionFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
}

pub async fn index(Query(filters): Query<CollectionFilters>) -> laravel::Result<Page> {
    let mut query = Collection::query()
        .filter(Collection::is_visible())
        .with(Collection::user);

    if !filters.q.is_empty() {
        query = query.filter(Collection::name.contains(&filters.q) | Collection::description.contains(&filters.q));
    }

    let collections = query.order_by(Collection::name).paginate(15).await?;

    Ok(inertia::render("Collections/Index", props! { collections, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render("Collections/Create", props! {}))
}

#[laravel::input(fills = Collection)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewCollection {
    #[validate(required, max_length(255))]
    pub name: String,
    pub description: Option<String>,
    #[serde(default)]
    pub is_public: bool,
}

pub async fn store(user: Authenticated<User>, Valid(input): Valid<NewCollection>) -> laravel::Result<Redirect> {
    let slug = Collection::unique_slug(&input.name).await?;
    let collection = create!(Collection {
        slug: Some(slug),
        user_id: Some(user.id),
        ..input
    })
    .await?;

    Ok(redirect!(show, &collection).with("status", "تم إنشاء المجموعة بنجاح"))
}

pub async fn show(mut collection: Collection) -> laravel::Result<Page> {
    ensure_visible(&collection)?;
    collection.load(Collection::user).await?;

    Ok(inertia::render("Collections/Show", props! { collection }))
}

pub async fn edit(user: Authenticated<User>, collection: Collection) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&collection)?;

    Ok(inertia::render("Collections/Edit", props! { collection }))
}

#[laravel::input(fills = Collection)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateCollection {
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    pub description: Sometimes<Option<String>>,
    pub is_public: Sometimes<bool>,
}

pub async fn update(mut collection: Collection, Valid(input): Valid<UpdateCollection>) -> laravel::Result<Redirect> {
    ensure_visible(&collection)?;

    update!(collection { ..input }).await?;

    Ok(redirect!(index).with("status", "تم تحديث المجموعة بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut collection: Collection) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&collection)?;

    update!(collection {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف المجموعة بنجاح"))
}

pub mod entities;

fn ensure_visible(collection: &Collection) -> laravel::Result<()> {
    if collection.deleted_at.is_some() {
        laravel::abort!(404, "المجموعة غير موجودة.");
    }

    Ok(())
}
