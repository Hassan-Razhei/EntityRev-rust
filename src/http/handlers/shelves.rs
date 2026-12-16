use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, Valid};
use serde::Serialize;

use crate::models::{Shelf, User, UserPolicy, Version};

#[laravel::query]
#[derive(Serialize)]
pub struct ShelfFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
}

pub async fn index(Query(filters): Query<ShelfFilters>) -> laravel::Result<Page> {
    let mut query = Shelf::query();

    if !filters.q.is_empty() {
        query = query.filter(
            Shelf::name.contains(&filters.q)
                | Shelf::library_name.contains(&filters.q)
                | Shelf::shelf_number.contains(&filters.q),
        );
    }

    let shelves = query.order_by(Shelf::name).order_by(Shelf::id).paginate(20).await?;

    Ok(inertia::render("Shelves/Index", props! { shelves, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render("Shelves/Create", props! {}))
}

#[laravel::input(fills = Shelf)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewShelf {
    #[validate(required, max_length(255))]
    pub name: String,
    #[validate(max_length(255))]
    pub library_name: Option<String>,
    #[validate(max_length(100))]
    pub hall_name: Option<String>,
    #[validate(max_length(50))]
    pub cabinet_number: Option<String>,
    #[validate(max_length(50), unique(Shelf::shelf_number))]
    pub shelf_number: Option<String>,
    pub description: Option<String>,
}

pub async fn store(Valid(input): Valid<NewShelf>) -> laravel::Result<Redirect> {
    let slug = Shelf::unique_slug(&input.name).await?;
    let shelf = create!(Shelf { slug, ..input }).await?;

    Ok(redirect!(show, &shelf).with("status", "تم إنشاء الرف بنجاح"))
}

pub async fn show(shelf: Shelf) -> laravel::Result<Page> {
    let shelf = Shelf::query()
        .with(Shelf::versions.query(|versions| {
            versions
                .filter(Version::is_visible())
                .with(Version::publisher)
                .order_by(Version::created_at.desc())
        }))
        .find_or_fail(shelf.id)
        .await?;

    Ok(inertia::render("Shelves/Show", props! { shelf }))
}

pub async fn edit(user: Authenticated<User>, shelf: Shelf) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render("Shelves/Edit", props! { shelf }))
}

#[laravel::input(fills = Shelf)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateShelf {
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    #[validate(max_length(255))]
    pub library_name: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub hall_name: Sometimes<Option<String>>,
    #[validate(max_length(50))]
    pub cabinet_number: Sometimes<Option<String>>,
    #[validate(max_length(50), unique(Shelf::shelf_number, ignore = route("shelf")))]
    pub shelf_number: Sometimes<Option<String>>,
    pub description: Sometimes<Option<String>>,
}

pub async fn update(mut shelf: Shelf, Valid(input): Valid<UpdateShelf>) -> laravel::Result<Redirect> {
    update!(shelf { ..input }).await?;

    Ok(redirect!(show, &shelf).with("status", "تم تحديث الرف بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, shelf: Shelf) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;

    shelf.delete().await?;

    Ok(redirect!(index).with("status", "تم حذف الرف بنجاح"))
}

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn bulk_destroy(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    Shelf::query().filter(Shelf::id.is_in(&input.ids)).delete().await?;

    Ok(redirect!(index).with("status", "تم حذف الرفوف المحددة بنجاح"))
}
