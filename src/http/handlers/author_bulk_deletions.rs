use laravel::model::update;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::Valid;

use crate::http::handlers::authors;
use crate::models::{Author, UserPolicy};

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn store(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    update!(Author::query().filter(Author::id.is_in(&input.ids) & Author::is_visible()) {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(authors::index).with("status", "تم حذف المؤلفين المحددين بنجاح"))
}
