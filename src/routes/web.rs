use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::prelude::*;
use laravel::routing::resource;

use crate::http::handlers::{
    activities, audios, auth, authors, bookers, books, categories, collections, comments, dashboard, deletions,
    languages, manuscripts, media, notes, publishers, search, series, shelves, studio, system, tags, topics, videos,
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
        resource!(tags);
        resource!(languages);
        resource!(shelves);
        resource!(bookers);
        resource!(comments);
        resource!(notes);

        route
            .middleware(ensure_user_has_role("super_admin,system_auditor"))
            .group(|route| {
                resource!(activities::{index, show});
                resource!(deletions::{index, show});
            });

        route
            .middleware(ensure_user_has_role("transcriber,editor,chief_editor,super_admin"))
            .group(|route| {
                route.get("/studio/resume", studio::resume);

                route.get("/studio/{type}/{slug}/{child_id?}", studio::editor::show);
                route.post("/studio/{type}/{slug}/save", studio::editor::save_full);
                route.post("/studio/{type}/{slug}/{child_id}/save", studio::editor::save);
                route.get("/studio/{type}/{slug}/{child_id}/versions", studio::editor::versions);
                route.get(
                    "/studio/{type}/{slug}/{child_id}/versions/{version_number}",
                    studio::editor::show_version,
                );
                route.post(
                    "/studio/{type}/{slug}/{child_id}/versions/{version_number}/restore",
                    studio::editor::restore,
                );
                route.post("/studio/{type}/{slug}/nodes", studio::nodes::store);

                route.post("/api/book-children/{id}/save", studio::book_contents::save);
                route.post(
                    "/api/book-children/{id}/restore/{version?}",
                    studio::book_contents::restore,
                );

                route.post("/api/segments", studio::segments::store);
                route.put("/api/segments/{id}", studio::segments::update);
                route.delete("/api/segments/{id}", studio::segments::destroy);

                route.post("/api/studio/locks", studio::locks::acquire_studio_lock);
                route.post(
                    "/api/studio/locks/{node_id}/heartbeat",
                    studio::locks::heartbeat_studio_lock,
                );
                route.delete("/api/studio/locks/{node_id}", studio::locks::release_studio_lock);

                route.post("/api/document-locks", studio::locks::acquire_document_lock);
                route.post(
                    "/api/document-locks/{entity_type}/{entity_id}/heartbeat",
                    studio::locks::heartbeat_document_lock,
                );
                route.delete(
                    "/api/document-locks/{entity_type}/{entity_id}",
                    studio::locks::release_document_lock,
                );
            });

        route.middleware(ensure_user_has_role("super_admin")).group(|route| {
            route.get("/superadmin/dashboard", dashboard::admin);
            route.post("/api/system/run-command", system::run_command);
            route.post("/api/system/list-files", system::list_files);
        });
    });

    route.fallback(async || laravel::abort(404));
}
