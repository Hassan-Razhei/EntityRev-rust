use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::{LimitUploads, Throttle};
use laravel::prelude::*;
use laravel::routing::resource;

use crate::http::handlers::{
    activities, audios, auth, author_bulk_deletions, author_force_deletions, author_restorations, authors,
    booker_bulk_deletions, bookers, books, categories, category_bulk_deletions, collections, comments, dashboard,
    deletions, language_bulk_deletions, languages, manuscript_viewers, manuscripts, media, notes,
    publisher_bulk_deletions, publishers, reader, search, series, series_bulk_deletions, shelf_bulk_deletions, shelves,
    studio, system, tag_bulk_deletions, tags, topic_bulk_deletions, topics, uploads, videos,
};
use crate::http::middleware::{ensure_user_has_role, ensure_user_is_active};

pub fn routes(route: &mut Router) {
    route.redirect("/", "/login");

    // Public media streaming, with range requests so audio and video can seek.
    route.prefix("/stream").group(|route| {
        route.get("/audio/{*path}", media::audio);
        route.get("/video/{*path}", media::video);
        route.get("/image/{*path}", media::image);
    });

    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", auth::login::show);
        route
            .post("/login", auth::login::store)
            .middleware(Throttle::per_minute(5).bucket("login"));
        route.get("/register", auth::register::show);
        route
            .post("/register", auth::register::store)
            .middleware(Throttle::per_minute(10).bucket("register"));
    });

    route.post("/logout", auth::login::destroy).middleware(Authenticate);

    route.middleware((Authenticate, ensure_user_is_active)).group(|route| {
        route.get("/dashboard", dashboard::show);
        route.get("/search", search::show);

        route
            .post("/uploads/covers", uploads::cover)
            .middleware(LimitUploads::megabytes(3));
        route
            .post("/uploads/logos", uploads::logo)
            .middleware(LimitUploads::megabytes(3));
        route
            .post("/uploads/thumbnails", uploads::thumbnail)
            .middleware(LimitUploads::megabytes(3));
        route
            .post("/uploads/books", uploads::book)
            .middleware(LimitUploads::megabytes(55));
        route
            .post("/uploads/manuscripts", uploads::manuscript)
            .middleware(LimitUploads::megabytes(55));
        route
            .post("/uploads/audios", uploads::audio)
            .middleware(LimitUploads::megabytes(55));
        route
            .post("/uploads/videos", uploads::video)
            .middleware(LimitUploads::megabytes(105));

        route.get("/reader/{entity_type}/{slug}/search", reader::search);
        route.post("/api/reader/position", reader::save_position);
        route.get("/books/{book}/reader/{child_id?}", reader::book_show);

        route.post("/categories/bulk-destroy", category_bulk_deletions::store);
        resource!(categories);
        route.post("/authors/bulk-destroy", author_bulk_deletions::store);
        route.post("/authors/{author}/restore", author_restorations::store);
        route.delete("/authors/{author}/force-delete", author_force_deletions::destroy);
        resource!(authors);
        route.post("/books/{book}/restore", books::restore);
        resource!(books);
        route.get("/manuscripts/{manuscript}/viewer/{child_id?}", manuscript_viewers::show);
        route.post("/manuscripts/{manuscript}/restore", manuscripts::restore);
        resource!(manuscripts);
        route.post("/audios/{audio}/restore", audios::restore);
        resource!(audios);
        route.post("/videos/{video}/restore", videos::restore);
        resource!(videos);
        route.post("/publishers/bulk-destroy", publisher_bulk_deletions::store);
        resource!(publishers);
        route.post("/topics/bulk-destroy", topic_bulk_deletions::store);
        resource!(topics);
        route.post("/series/bulk-destroy", series_bulk_deletions::store);
        resource!(series::entities);
        resource!(series);
        resource!(collections::entities);
        resource!(collections);
        route.post("/tags/bulk-destroy", tag_bulk_deletions::store);
        resource!(tags);
        route.post("/languages/bulk-destroy", language_bulk_deletions::store);
        resource!(languages);
        route.post("/shelves/bulk-destroy", shelf_bulk_deletions::store);
        resource!(shelves);
        route.post("/bookers/bulk-destroy", booker_bulk_deletions::store);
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
                route
                    .post("/studio/uploads", studio::uploads::store)
                    .middleware(LimitUploads::megabytes(12));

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
            route.redirect("/system/commands", "/superadmin/dashboard#commands");
            route.post("/api/system/run-command", system::run_command);
            route.post("/api/system/list-files", system::list_files);
        });
    });

    // The public reader is registered after the authenticated routes so
    // `/reader/{type}/{slug}/search` matches its own route first.
    route.get("/reader/{entity_type}/{slug}/{child_id?}", reader::show);

    route.fallback(async || laravel::abort(404));
}
