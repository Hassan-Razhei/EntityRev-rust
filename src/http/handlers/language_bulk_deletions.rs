use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::Valid;

use crate::http::handlers::languages;
use crate::models::{Language, UserPolicy};

#[laravel::input]
#[validate(authorize(UserPolicy::soft_delete_records))]
pub struct BulkDestroy {
    #[validate(required, min_items(1), max_items(100))]
    pub ids: Vec<Uuid>,
}

pub async fn store(Valid(input): Valid<BulkDestroy>) -> laravel::Result<Redirect> {
    Language::query()
        .filter(Language::id.is_in(&input.ids))
        .delete()
        .await?;

    Ok(redirect!(languages::index).with("status", "تم حذف اللغات المحددة بنجاح"))
}
