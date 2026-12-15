use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::models::{Deletion, User};

#[laravel::query]
#[derive(Serialize)]
pub struct DeletionFilters {
    #[default]
    #[validate(max_length(100))]
    pub search: String,
}

pub async fn index(Query(filters): Query<DeletionFilters>) -> laravel::Result<Page> {
    let mut query = Deletion::query().with(Deletion::user);

    if !filters.search.is_empty() {
        query = query.filter(
            Deletion::reason.contains(&filters.search)
                | Deletion::user.exists_where(User::name.contains(&filters.search)),
        );
    }

    let deletions = query
        .order_by(Deletion::deleted_at.desc())
        .order_by(Deletion::id.desc())
        .paginate(20)
        .await?;

    Ok(inertia::render("Deletions/Index", props! { deletions, filters }))
}

pub async fn show(mut deletion: Deletion) -> laravel::Result<Page> {
    deletion.load(Deletion::user).await?;

    Ok(inertia::render("Deletions/Show", props! { deletion }))
}
