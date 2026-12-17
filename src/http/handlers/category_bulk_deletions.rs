use laravel::model::update;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::Valid;

use crate::http::handlers::categories;
use crate::models::{Category, UserPolicy};

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn store(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    update!(Category::query().filter(Category::id.is_in(&input.ids) & Category::is_visible()) {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(categories::index).with("status", "تم حذف التصنيفات المحددة بنجاح"))
}
