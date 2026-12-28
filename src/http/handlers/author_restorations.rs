use laravel::auth::Authenticated;
use laravel::model::update;
use laravel::prelude::*;
use laravel::time::Timestamp;

use crate::http::handlers::authors;
use crate::http::handlers::redirect_to_origin;
use crate::models::{Author, User, UserPolicy};

pub async fn store(user: Authenticated<User>, mut author: Author, request: Request) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::soft_delete_records, ()).await?;

    update!(author {
        deleted_at: None::<Timestamp>
    })
    .await?;

    Ok(redirect_to_origin(&request, redirect!(authors::index)).with("status", "تمت استعادة المؤلف بنجاح"))
}
