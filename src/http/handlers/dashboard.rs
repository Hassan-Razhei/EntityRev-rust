use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};

use crate::models::User;

#[laravel::auth::page(home)]
pub async fn show(_user: Authenticated<User>) -> Page {
    inertia::render("Dashboard", props! {})
}

pub async fn admin(_user: Authenticated<User>) -> Page {
    inertia::render("AdminDashboard/Index", props! {})
}
