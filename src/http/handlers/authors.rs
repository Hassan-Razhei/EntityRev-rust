use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use laravel::validation::{Sometimes, Valid};
use serde::Serialize;

use crate::models::{Author, User, UserPolicy};

#[laravel::query]
#[derive(Serialize)]
pub struct AuthorFilters {
    #[default]
    #[validate(max_length(100))]
    pub q: String,
}

pub async fn index(Query(filters): Query<AuthorFilters>) -> laravel::Result<Page> {
    let mut query = Author::query().filter(Author::is_visible());

    if !filters.q.is_empty() {
        query = query.filter(
            Author::full_name.contains(&filters.q)
                | Author::famous_name.contains(&filters.q)
                | Author::bio.contains(&filters.q),
        );
    }

    let authors = query.order_by(Author::full_name).paginate(12).await?;

    Ok(inertia::render("Authors/Index", props! { authors, filters }))
}

pub async fn create(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;

    Ok(inertia::render("Authors/Create", props! {}))
}

#[laravel::input(fills = Author)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct NewAuthor {
    #[validate(required, max_length(500))]
    pub full_name: String,
    #[validate(required, max_length(255))]
    pub famous_name: String,
    #[validate(max_length(100))]
    pub kunya: Option<String>,
    #[validate(max_length(100))]
    pub laqab: Option<String>,
    #[validate(max_length(255))]
    pub nisba: Option<String>,
    #[validate(min_value(1), max_value(1500))]
    pub birth_hijri_year: Option<i32>,
    #[validate(min_value(1), max_value(1500))]
    pub death_hijri_year: Option<i32>,
    #[validate(min_value(-2000), max_value(2100))]
    pub birth_gregorian_year: Option<i32>,
    #[validate(min_value(-2000), max_value(2100))]
    pub death_gregorian_year: Option<i32>,
    #[validate(min_value(1), max_value(15))]
    pub century_hijri: Option<i16>,
    #[validate(max_length(100))]
    pub madhab: Option<String>,
    #[validate(max_length(255))]
    pub original_region: Option<String>,
    pub bio: Option<String>,
    #[validate(max_length(50))]
    pub viaf_id: Option<String>,
    #[validate(max_length(50))]
    pub wikidata_id: Option<String>,
    #[serde(default)]
    pub is_verified: bool,
}

pub async fn store(Valid(input): Valid<NewAuthor>) -> laravel::Result<Redirect> {
    let slug = Author::unique_slug(&input.full_name).await?;
    let author = create!(Author { slug, ..input }).await?;

    Ok(redirect!(show, &author).with("status", "تم إضافة المؤلف بنجاح"))
}

pub async fn show(author: Author) -> laravel::Result<Page> {
    ensure_visible(&author)?;

    let author = Author::query()
        .with_count((Author::books, Author::manuscripts, Author::audios, Author::videos))
        .find_or_fail(author.id)
        .await?;

    Ok(inertia::render("Authors/Show", props! { author }))
}

pub async fn edit(user: Authenticated<User>, author: Author) -> laravel::Result<Page> {
    user.authorize(UserPolicy::curate_metadata, ()).await?;
    ensure_visible(&author)?;

    Ok(inertia::render("Authors/Edit", props! { author }))
}

#[laravel::input(fills = Author)]
#[validate(authorize(UserPolicy::curate_metadata))]
pub struct UpdateAuthor {
    #[validate(required, max_length(500))]
    pub full_name: Sometimes<String>,
    #[validate(required, max_length(255))]
    pub famous_name: Sometimes<String>,
    #[validate(max_length(100))]
    pub kunya: Sometimes<Option<String>>,
    #[validate(max_length(100))]
    pub laqab: Sometimes<Option<String>>,
    #[validate(max_length(255))]
    pub nisba: Sometimes<Option<String>>,
    #[validate(min_value(1), max_value(1500))]
    pub birth_hijri_year: Sometimes<Option<i32>>,
    #[validate(min_value(1), max_value(1500))]
    pub death_hijri_year: Sometimes<Option<i32>>,
    #[validate(min_value(-2000), max_value(2100))]
    pub birth_gregorian_year: Sometimes<Option<i32>>,
    #[validate(min_value(-2000), max_value(2100))]
    pub death_gregorian_year: Sometimes<Option<i32>>,
    #[validate(min_value(1), max_value(15))]
    pub century_hijri: Sometimes<Option<i16>>,
    #[validate(max_length(100))]
    pub madhab: Sometimes<Option<String>>,
    #[validate(max_length(255))]
    pub original_region: Sometimes<Option<String>>,
    pub bio: Sometimes<Option<String>>,
    #[validate(max_length(50))]
    pub viaf_id: Sometimes<Option<String>>,
    #[validate(max_length(50))]
    pub wikidata_id: Sometimes<Option<String>>,
    pub is_verified: Sometimes<bool>,
}

pub async fn update(mut author: Author, Valid(input): Valid<UpdateAuthor>) -> laravel::Result<Redirect> {
    ensure_visible(&author)?;

    update!(author { ..input }).await?;

    Ok(redirect!(show, &author).with("status", "تم تحديث بيانات المؤلف بنجاح"))
}

pub async fn destroy(user: Authenticated<User>, mut author: Author) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;
    ensure_visible(&author)?;

    update!(author {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف المؤلف بنجاح"))
}

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn bulk_destroy(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    update!(Author::query().filter(Author::id.is_in(&input.ids) & Author::is_visible()) {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(index).with("status", "تم حذف المؤلفين المحددين بنجاح"))
}

pub async fn restore(user: Authenticated<User>, mut author: Author) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;

    update!(author {
        deleted_at: None::<Timestamp>
    })
    .await?;

    Ok(redirect!(index).with("status", "تمت استعادة المؤلف بنجاح"))
}

pub async fn force_delete(user: Authenticated<User>, author: Author) -> laravel::Result<Redirect> {
    if !user.is_super_admin() {
        laravel::abort!(403, "الحذف النهائي متاح للمدير العام فقط.");
    }

    author.delete().await?;

    Ok(redirect!(index).with("status", "تم حذف المؤلف نهائياً بنجاح"))
}

fn ensure_visible(author: &Author) -> laravel::Result<()> {
    if author.deleted_at.is_some() {
        laravel::abort!(404, "المؤلف غير موجود.");
    }

    Ok(())
}
