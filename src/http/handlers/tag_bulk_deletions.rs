use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::Valid;

use crate::http::handlers::tags;
use crate::models::{Tag, UserPolicy};

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn store(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    Tag::query().filter(Tag::id.is_in(&input.ids)).delete().await?;

    Ok(redirect!(tags::index).with("status", "تم حذف الوسوم المحددة بنجاح"))
}
