pub mod book_contents;
pub mod editor;
pub mod locks;
pub mod nodes;
pub mod responses;
pub mod segments;
pub mod uploads;

use laravel::prelude::*;

/// Placeholder for the studio's resume screen, which only studio staff may reach.
pub async fn resume() -> Redirect {
    Redirect::to("/dashboard")
}
