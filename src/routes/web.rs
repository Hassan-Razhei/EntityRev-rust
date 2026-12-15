use laravel::prelude::*;

use crate::http::handlers::auth;

pub fn routes(route: &mut Router) {
    route.redirect("/", "/login");
    route.get("/login", auth::login::show);

    route.fallback(async || laravel::abort(404));
}
