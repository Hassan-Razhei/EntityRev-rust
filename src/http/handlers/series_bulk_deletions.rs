use laravel::model::update;
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::Valid;

use crate::http::handlers::series;
use crate::models::{Series, UserPolicy};

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn store(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    update!(Series::query().filter(Series::id.is_in(&input.ids) & Series::is_visible()) {
        deleted_at: laravel::now()
    })
    .await?;

    Ok(redirect!(series::index).with("status", "تم حذف السلاسل المحددة بنجاح"))
}
