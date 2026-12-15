use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use serde_json::json;

use crate::models::User;

pub async fn show(_user: Authenticated<User>) -> Page {
    inertia::render(
        "Search/Index",
        props! {
            term => "",
            results => json!({}),
        },
    )
}
