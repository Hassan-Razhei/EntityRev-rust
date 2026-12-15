use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::prelude::*;
use laravel::routing::resource;

use crate::http::handlers::{
    audios, auth, authors, books, categories, collections, dashboard, manuscripts, media, publishers, search, series,
    studio, topics, videos,
};
use crate::http::middleware::{ensure_user_has_role, ensure_user_is_active};

pub fn routes(route: &mut Router) {
    route.redirect("/", "/login");

    // Public media streaming, with range requests so audio and video can seek.
    route.prefix("/stream").group(|route| {
        route.get("/audio/{*path}", media::audio);
        route.get("/video/{*path}", media::video);
    });

    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", auth::login::show);
        route.post("/login", auth::login::store);
    });

    route.post("/logout", auth::login::destroy).middleware(Authenticate);

    route.middleware((Authenticate, ensure_user_is_active)).group(|route| {
        route.get("/dashboard", dashboard::show);
        route.get("/search", search::show);

        resource!(categories);
        resource!(authors);
        resource!(books);
        resource!(manuscripts);
        resource!(audios);
        resource!(videos);
        resource!(publishers);
        resource!(topics);
        resource!(series);
        resource!(collections);

        route
            .get("/studio/resume", studio::resume)
            .middleware(ensure_user_has_role("transcriber,editor,chief_editor,super_admin"));

        route.middleware(ensure_user_has_role("super_admin")).group(|route| {
            route.get("/superadmin/dashboard", dashboard::admin);
        });
    });

    route.fallback(async || laravel::abort(404));
}
