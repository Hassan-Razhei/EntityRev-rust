use laravel::prelude::*;

/// Placeholder for the studio's resume screen, which only studio staff may reach.
pub async fn resume() -> Redirect {
    Redirect::to("/dashboard")
}
