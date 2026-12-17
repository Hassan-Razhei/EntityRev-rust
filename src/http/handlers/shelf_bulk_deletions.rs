use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::Valid;

use crate::http::handlers::shelves;
use crate::models::{Shelf, UserPolicy};

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn store(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    Shelf::query().filter(Shelf::id.is_in(&input.ids)).delete().await?;

    Ok(redirect!(shelves::index).with("status", "تم حذف الرفوف المحددة بنجاح"))
}
