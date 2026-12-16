use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::actions::dashboard::cockpit::{CockpitFilters, cockpit};
use crate::models::User;

#[laravel::auth::page(home)]
pub async fn show(_user: Authenticated<User>) -> Page {
    inertia::render("Dashboard", props! {})
}

pub async fn admin(_user: Authenticated<User>, Query(filters): Query<CockpitFilters>) -> laravel::Result<Page> {
    let cockpit = cockpit(filters).await?;

    Ok(inertia::render("AdminDashboard/Index", cockpit))
}
