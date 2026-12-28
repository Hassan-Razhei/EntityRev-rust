# Architecture

[Back to documentation index](README.md)

## Overview

EntityRev is a full-stack Laravel for Rust application:

- **Backend:** Rust binary/library `entity-rev-rust` (library crate `app`, edition 2024, minimum Rust 1.99) using `laravel-rust = "=0.3.0"` with features `database-postgres`, `inertia`, `opentelemetry`. `mimalloc` is the global allocator; `serde`, `serde_json`, `thiserror`, `tokio` (`fs`, `io-util`, `macros`), and `tracing` are direct dependencies.
- **Frontend:** Inertia v3 single-page app with Vue 3, TypeScript, Tailwind CSS v4, and Vite Plus (`vp`); Tiptap editor, custom media player, reader, manuscript viewer, and admin cockpit.
- **Database:** PostgreSQL with `ltree`, `pg_trgm`, and `vector` extensions. Schema comes from imported SQL migrations plus functions/triggers and a `rust_sessions` schema-builder migration.
- **Domain:** Arabic-first RTL archive of books, manuscripts, audio, and video, with cataloging, polymorphic taxonomy/catalog relations, studio editing with revisions/locks, public reader, media streaming, search, roles/RBAC, and admin cockpit.

## Repository layout

| Path | Responsibility |
| --- | --- |
| `src/main.rs` | Global allocator + `app::configure().run()` |
| `src/lib.rs` | Module exports; embeds `database/seeders/mod.rs` as `seeders`; exports `configure`, `create` |
| `src/app.rs` | Bootstrap: migrations, session auth, routes/health, Inertia middleware, boot DB check |
| `src/routes/web.rs` | All web routes/groups/fallback |
| `src/http/handlers/` | Typed handlers by resource/domain + JSON APIs |
| `src/http/middleware/` | Role, active-account, Inertia shared props |
| `src/models/` | Model structs, enums, factories, policies, polymorphic relation descriptors |
| `src/actions/` | Reusable actions: studio, reader, manuscript viewer, dashboard (stats/cockpit), system tools |
| `src/config/` | Typed sections: database, CORS, media, services |
| `src/console/` | Commands (`inspire`, `studio:cleanup-locks`) and schedule |
| `src/events/`, `src/listeners/` | Starter `ExampleEvent` + `handle_example` listener |
| `src/testing.rs` | Test app builder, test DB name guard, env overrides |
| `database/migrations/` | 55 migration files (schema DDL, functions, triggers, session table) |
| `database/seeders/` | Default idempotent development seeder |
| `resources/views/app.html` | Inertia root HTML (RTL/Cairo/theme script/Vite) |
| `resources/js/` | Vue pages/layouts/components/composables + architecture ownership map/tests |
| `resources/css/app.css` | Tailwind v4 entry |
| `tests/` | 33 Rust test files + bcrypt fixture |
| `docs/` | This documentation set; see [Code map](code-map.md) for file-by-file map |

## Boot sequence

1. `src/main.rs` defines `#[global_allocator] static GLOBAL: mimalloc::MiMalloc` and returns `app::configure().run()`.
2. `app::configure()` in `src/app.rs`:
   - `laravel::db::migrations!(fn migrations = "database/migrations")` registers migrations.
   - `.with_auth(...)` registers session authentication with `model::Users<User>`.
   - `.with_routing(...)` registers `routes::web::routes` as web routes and `.health("/up")`.
   - `.with_middleware(...)` appends `inertia::middleware(HandleInertiaRequests)` to the `web` group.
   - `.booted(async |_| { db::query!("SELECT 1").statement().await?; Ok(()) })` verifies DB connectivity on boot.
3. `run()` dispatches to HTTP serving (default) or a console command; framework commands and application commands (`#[command]` discovery in crate `app`) are available. `#[schedule::tasks]` in `src/console/mod.rs` is discovered automatically.

## Request lifecycle

### Middleware order

Framework `web` middleware group includes `HandleInertiaRequests` (appended). Route groups add:

1. `RedirectIfAuthenticated` on `/login` and `/register` (GET/POST).
2. `Authenticate` on `POST /logout` and on the main authenticated group.
3. `ensure_user_is_active` on the main authenticated group (`Authenticate`, `ensure_user_is_active`): if `auth.user()` is present and `!is_active`, calls `auth.logout()` then `abort!(403, Arabic message)`.
4. Nested role groups: audit (`ensure_user_has_role("super_admin,system_auditor")`), studio (`"transcriber,editor,chief_editor,super_admin"`), cockpit/system (`"super_admin"`).
5. `LimitUploads::megabytes(55|105)` on large upload routes.
6. Framework `File` serving/range behavior for `/stream/*`.

`ensure_user_has_role` splits a comma list, compares `user.role.value()`; unauthenticated JSON requests get `401`, otherwise redirect `/login`; disallowed roles get `403` with role label in the Arabic error message.

### Handler pipeline

Typical handler pattern (`src/http/handlers/`):

1. Extract `Authenticated<User>`, route-bound model (`Book`, `Manuscript`, etc.), `Params<T>`, `Query<T>` (`#[laravel::query]`), or `Valid<T>` body (`#[laravel::input]`).
2. Authorize via input attributes (`#[validate(authorize(UserPolicy::..., ...))]`) or explicit `user.authorize(UserPolicy::..., ())` / policy checks / `user.can_*()`.
3. Validate fields with attributes (`required`, `max_length`, `unique`, `exists`, `one_of`, `mimes`, `file`, `image`, numeric ranges, `Sometimes<T>` for partial updates).
4. Execute model queries/creates/updates, relation syncs, or domain actions under `src/actions/`.
5. Return:
   - Inertia page: `inertia::render("Area/Page", props!{...})`.
   - Form redirect: `redirect!(handler, target)` with optional `.with("status", "...")`; entity actions use `redirect_to_origin(&request, fallback)` so a safe `X-Cockpit-Return-To` cockpit URL (path/query/hash) is returned to after success.
   - JSON: `Json<...>` or `(StatusCode, Json(...)).into_response()`; errors via `abort!(status, message)` or returned `laravel::Error`.
   - File: `File::new(path)` with headers/content-type for `/stream/*`.

### Error handling and Inertia

- `HandleInertiaRequests::error_page()` returns `Some("Error")`, so Inertia error responses render `resources/js/pages/Error.vue` with error props and shared props (shared props may fail/be omitted on error).
- Handlers use Arabic error messages for user-facing 403/404/422/423/409 cases; many `show`/`update` handlers call local `ensure_visible` and abort `404` for soft-deleted records.
- Unique validation failures and invalid inputs are returned by framework validation; form flows present errors via Inertia.
- Studio lock conflicts return `423 Locked` JSON `{ message, code: "lock_conflict", locked_by, expires_at }` via `studio/responses.rs::lock_conflict`; full-save rejections return `409`/`422` JSON with stable `code` values.

## Module/domain map

### Authentication and authorization

- `User` implements `Authenticatable`; `UserRole` carries 12 roles, weights, labels, sectors, capability helpers. `UserPolicy` defines 14 operational abilities + immutable audit abilities; `CommentPolicy`/`NotePolicy` restrict ownership with super-admin bypass.
- `HandleInertiaRequests::share` sends `name`, session `status`, and sanitized `auth.user` (`id`, `name`, `email`, `role`, `role_label`, `role_weight`, `badge_color`, `is_active`, `can` map).
- Details and matrix: [Access control](access-control.md).

### Library and catalog

- Resource CRUD handlers under `src/http/handlers/` for books, manuscripts, audios, videos, authors, publishers, bookers, categories, topics, series, collections, tags, languages, shelves, comments, notes.
- Shared option builders in `options.rs`; slug generation via model `unique_slug`; relation syncs through polymorphic membership (`authors`, `categories`, etc.) and join descriptors in `src/models/relations.rs`.
- Series form a self-parent tree (`parent`/`children`, optional `kind`, cycle guard) and attach content entities via `seriables` with nullable `position`. Audios/videos track optional base recordings (`base_audio`/`base_video`), `keep_priority`, and video `animated_preview_path`; `folder`/`file_last_modified_at` are import-only provenance metadata.
- Bulk/extra deletion handlers (`*_bulk_deletions.rs`, author restore/force delete, series/collection entity attach).
- Uploads stored via `public` disk; `resourceUpload.ts` mirrors client validation.
- Details: [Library and catalog](library-and-catalog.md), [HTTP handler reference](handler-reference.md).

### Studio and content model

- Four archive entity types (`book`, `manuscript`, `audio`, `video`) own `content_nodes` trees. Node kinds constrained per entity type; `render_node` emits structure markers; `aggregate_content` builds full document (tree order for books/manuscripts, recording order for media).
- `src/actions/studio/` implements node/full saves, hash-based stale detection, milestone revisions (`node_revisions`), version preview/restore, soft/hard lock leases (`studio_locks`, `document_locks`), media segment CRUD/resequencing, and book-children API.
- PostgreSQL triggers maintain content tree `path`/`depth`/`is_leaf`, cascade soft-delete/restore, assign revision versions, maintain category path, guard parent updates, and enforce lineage invariants.
- Details: [Studio](studio.md), [Database](database.md).

### Reader, search, media

- Public reader `reader::show` + authenticated `reader::book_show`; `can_read` allows non-restricted or users with `can_view_restricted()`; restricted denials return 404.
- Per-entity search scans nodes in handler (case-insensitive substring on title/plain_text; snippet/timestamp/page); global search matches up to five titles/names per six catalog types.
- Reading positions upsert per user/entity; only authenticated users can save.
- Manuscript viewer builds ordered pages, sibling copies sharing `work_code`, page image fallback chain.
- `/stream/*` serves files from `MEDIA_ROOT` with path traversal/symlink guards, fallback directories, range support, long cache headers.
- Details: [Reader and media](reader-and-media.md).

### Admin cockpit and system tools

- `/superadmin/dashboard` (`dashboard::admin`) calls `actions::dashboard::cockpit::cockpit(filters)` and renders `AdminDashboard/Index`.
- `stats::stats()` computes visible counts per entity, status counts, studio pipeline counts, book funnel counts, soft-deleted total from five entity tables; `cockpit.rs` queries paginated filtered lists, recent users/activities, deletions with retention days, taxonomy/studio/version lists and raw db columns via allow-lists.
- System endpoints restricted to `super_admin` route group + handler `ensure_system_admin()`: whitelisted commands in `SystemCommand` and sandboxed `storage/app` directory listing (`actions/system/mod.rs`).
- Details: [Operations](operations.md), [HTTP handler reference](handler-reference.md).

### Frontend integration

- Inertia pages live in `resources/js/pages/`; `resources/views/app.html` resolves `resources/js/pages/<page.component>.vue` via `vite(...)`.
- Page props are serialized Rust structs/`props!` matching snake_case JSON contracts mirrored in `composables/studioContracts.ts` and `useAdminCockpit.ts`.
- Vue architecture is enforced by `resources/js/__tests__/architecture.test.ts` + `ownershipMap.ts`: domains (studio/editor/player/reader/table/manuscripter/cockpit/resources), shell owners (layouts/shared/entry), import direction rules, naming patterns, frozen cross-domain allowlist (baseline 124), test mirroring.
- Details: [Frontend](frontend.md), [Frontend reference](frontend-reference.md).

## Background work and integration status

- **Queue:** database connection default; `npm run dev` starts `queue:work`; tests force `sync`. No job classes were found under `src/` in this repository.
- **Scheduler:** two tasks (`inspire` hourly, `studio:cleanup-locks` every minute), run locally with `schedule:work`; production via cron `schedule:run`.
- **Events/listeners:** only starter `ExampleEvent`/`handle_example` (logs ID); no domain event dispatch calls found in handlers/actions.
- **Workflows:** framework registers `/_workflow/resume` route and commands, but no application workflow definitions exist under `src/`.
- **Mail/SMS/Slack/AWS:** variables in `.env.example` are starter/placeholder configuration; no application mailables/handlers found.
- **Observability:** `opentelemetry` feature enabled; traced OTLP env example commented in `.env.example`; default logging `stderr`; `src/config/services.rs` has example Sentry config section without wired SDK.

## Cross-cutting invariants

- Soft delete via `deleted_at` on most domain tables; tags/languages/shelves hard-delete; users use `is_active`; content tree cascades are trigger-driven.
- Unique slugs generated at creation using all rows including deleted; unique constraints back slugs/emails/ISBN/URN/serial/shelf numbers where defined.
- Content edits guarded by transaction + lock assertion (node or document) + optimistic content hash comparison (`base_content_hashes`); marker HTML contract shared between backend renderer and Tiptap extensions.
- JSON mutations require CSRF via XSRF cookie; all JSON clients share CSRF header logic.
- Path safety: `/stream/*` rejects `..`, absolute/NUL paths, escapes after canonicalization/symlinks; system file browser sandboxed to `storage/app`; commands whitelisted (no shell).
- Seeders idempotent; test app isolated DB copies and enforced database name.

See [Development guide](development-guide.md) for extension checklists and known limitations.
