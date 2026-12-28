use laravel::model::update;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::ValidRequest;

use crate::http::handlers::publishers;
use crate::http::handlers::redirect_to_origin;
use crate::models::{Publisher, UserPolicy};

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn store(valid: ValidRequest<BulkDestroy>) -> laravel::Result<Redirect> {
    let (input, request) = valid.into_parts();
    update!(Publisher::query().filter(Publisher::id.is_in(&input.ids) & Publisher::is_visible()) {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(publishers::index)).with("status", "تم حذف دور النشر المحددة بنجاح"))
}
