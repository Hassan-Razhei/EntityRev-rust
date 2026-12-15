use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::models::{Activity, User};

#[laravel::query]
#[derive(Serialize)]
pub struct ActivityFilters {
    #[default]
    #[validate(max_length(100))]
    pub search: String,
    #[validate(max_length(100))]
    pub activity_type: Option<String>,
}

pub async fn index(Query(filters): Query<ActivityFilters>) -> laravel::Result<Page> {
    let mut query = Activity::query().with(Activity::user);

    if !filters.search.is_empty() {
        query = query.filter(
            Activity::description.contains(&filters.search)
                | Activity::user.exists_where(User::name.contains(&filters.search)),
        );
    }

    if let Some(activity_type) = filters
        .activity_type
        .as_deref()
        .filter(|activity_type| !activity_type.is_empty())
    {
        query = query.filter(Activity::activity_type.eq(activity_type));
    }

    let activities = query
        .order_by(Activity::created_at.desc())
        .order_by(Activity::id.desc())
        .paginate(20)
        .await?;

    Ok(inertia::render("Activities/Index", props! { activities, filters }))
}

pub async fn show(mut activity: Activity) -> laravel::Result<Page> {
    activity.load(Activity::user).await?;

    Ok(inertia::render("Activities/Show", props! { activity }))
}
