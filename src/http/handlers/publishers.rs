use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid};
use serde::Serialize;

use crate::models::{Publisher, User, UserPolicy};

#[laravel::query]
#[derive(Serialize)]
pub struct PublisherFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
}

pub async fn index(Query(filters): Query<PublisherFilters>) -> laravel::Result<Page> {
    let mut query = Publisher::query().filter(Publisher::is_visible());

    if !filters.q.is_empty() {
        query = query.filter(Publisher::name.contains(&filters.q));
    }

    let publishers = query.order_by(Publisher::name).paginate(12).await?;

    Ok(inertia::render("Publishers/Index", props! { publishers, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render("Publishers/Create", props! {}))
}

#[laravel::input(fills = Publisher)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewPublisher {
    #[validate(required, max_length(255))]
    pub name: String,
    #[validate(max_length(3))]
    pub country_code: Option<String>,
    #[validate(max_length(100))]
    pub city: Option<String>,
    #[validate(max_length(500), url)]
    pub website_url: Option<String>,
    #[validate(min_value(1), max_value(2100))]
    pub establishment_year: Option<i32>,
    #[serde(default)]
    pub is_academic: bool,
    #[validate(max_length(1000))]
    pub logo_path: Option<String>,
}

pub async fn store(Valid(input): Valid<NewPublisher>) -> laravel::Result<Redirect> {
    let slug = Publisher::unique_slug(&input.name).await?;
    let publisher = create!(Publisher { slug, ..input }).await?;

    Ok(redirect!(show, &publisher).with("status", "تم إنشاء دار النشر بنجاح"))
}

pub async fn show(publisher: Publisher) -> laravel::Result<Page> {
    ensure_visible(&publisher)?;

    Ok(inertia::render("Publishers/Show", props! { publisher }))
}

pub async fn edit(user: Authenticated<User>, publisher: Publisher) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&publisher)?;

    Ok(inertia::render("Publishers/Edit", props! { publisher }))
}

#[laravel::input(fills = Publisher)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdatePublisher {
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    #[validate(max_length(3))]
    pub country_code: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub city: Sometimes<Option<String>>,
    #[validate(max_length(500), url)]
    pub website_url: Sometimes<Option<String>>,
    #[validate(min_value(1), max_value(2100))]
    pub establishment_year: Sometimes<Option<i32>>,
    pub is_academic: Sometimes<bool>,
    #[validate(max_length(1000))]
    pub logo_path: Sometimes<Option<String>>,
}

pub async fn update(mut publisher: Publisher, Valid(input): Valid<UpdatePublisher>) -> laravel::Result<Redirect> {
    ensure_visible(&publisher)?;

    update!(publisher { ..input }).await?;

    Ok(redirect!(show, &publisher).with("status", "تم تحديث دار النشر بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut publisher: Publisher) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&publisher)?;

    update!(publisher {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف دار النشر بنجاح"))
}

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn bulk_destroy(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    update!(Publisher::query().filter(Publisher::id.is_in(&input.ids) & Publisher::is_visible()) {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف دور النشر المحددة بنجاح"))
}

fn ensure_visible(publisher: &Publisher) -> laravel::Result<()> {
    if publisher.deleted_at.is_some() {
        laravel::abort!(404, "دار النشر غير موجودة.");
    }

    Ok(())
}
