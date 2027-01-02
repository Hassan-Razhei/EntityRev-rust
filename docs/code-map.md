# Code Map

[Back to documentation index](README.md)

Annotated map of application files outside dependencies and build output. Use this as a navigation index; detailed behavior lives in the linked guides.

## Root files

| Path | Purpose |
| --- | --- |
| `Cargo.toml` | Package `entity-rev-rust`, library crate `app`, Rust 2024 edition/min 1.99; dependencies `laravel-rust = "=0.3.0"` with `database-postgres`, `inertia`, `opentelemetry`; `mimalloc`, `serde`, `serde_json`, `thiserror`, `tokio`, `tracing`; dev profile trims debug info |
| `build.rs` | `cargo::rerun-if-changed=database/migrations` |
| `package.json` | Frontend deps/scripts (`dev` processes, build, SSR, types, check) and Node engine range |
| `vite.config.ts` | Vite Plus plugins (Laravel, Inertia, Vue, Tailwind), lint/fmt/test config, dev server watcher ignores |
| `tsconfig.json` | Strict TypeScript config, `@/*` path alias to `resources/js/*`, includes `.ts`/`.vue`/`vite.config.ts` |
| `.cargo/config.toml` | Optionally includes `config.local.toml` |
| `.env.example` | Documented environment template (app, logging/OTLP comment, DB, sessions, cache, queues, broadcast/Reverb, mail/SMS/Slack/AWS, `INERTIA_SSR`) |
| `.env.testing` | Test environment values (`entity_rust_test` DB, memory session/cache, sync queue, log/discard drivers, OTLP disabled) |
| `.github/workflows/rust-ci.yml` | CI: Postgres pgvector service, fmt/clippy, npm ci, types check, frontend tests (`LARAVEL_BYPASS_ENV_CHECK=1`), client build, cargo test |
| `AGENTS.md` / `CLAUDE.md` | Contributor/agent conventions and skill map |
| `README.md` | Project landing and quick start, links to `docs/` |
| `docs/` | This documentation set |
| `database/migrations/` | 55 migration files (PostgreSQL DDL dump, functions/triggers, schema-builder `rust_sessions`) |
| `database/seeders/` | Idempotent development seeders |
| `src/` | Rust backend |
| `resources/` | Inertia/Vue frontend, root HTML, CSS |
| `tests/` | Rust HTTP/feature/unit tests and bcrypt fixture |
| `storage/` | Runtime storage (`storage/app/public/...`, logs; not tracked contents) |

## Backend source map (`src/`)

### Bootstrap, routing, middleware, config

| File | Key contents |
| --- | --- |
| `main.rs` | `mimalloc` global allocator; calls `app::configure().run()` |
| `lib.rs` | Module exports; embeds `database/seeders/mod.rs` as `seeders`; exports `configure`/`create` |
| `app.rs` | `migrations!`, session auth `Users<User>`, web routes + health `/up`, Inertia middleware append, booted `SELECT 1` check |
| `routes/mod.rs` | `pub mod web` |
| `routes/web.rs` | All route groups, middleware guards, redirects, public reader ordering, fallback 404 |
| `http/middleware/mod.rs` | Re-exports middleware |
| `http/middleware/role.rs` | `ensure_user_has_role(roles: &'static str)`: comma list check; 401 JSON or `/login` redirect for guests; 403 with role label |
| `http/middleware/active.rs` | `ensure_user_is_active`: logs out and aborts 403 for frozen accounts |
| `http/middleware/handle_inertia_requests.rs` | Shared props `name`, `status`, sanitized `auth`; encrypted history; `Error` page |
| `config/mod.rs` | Declares `cors`, `database`, `media`, `services` |
| `config/database.rs` | `Database::from_env` + `postgres` connection default + `apply_env` |
| `config/cors.rs` | CORS for `api/*` (any methods/origins/headers, credentials false, max age 0) |
| `config/media.rs` | `Media { root }` from `MEDIA_ROOT` default `storage/app/public` |
| `config/services.rs` | Example `Sentry { dsn }` config section from `SENTRY_DSN` |
| `console/mod.rs` | Schedule: `inspire` hourly, `studio:cleanup-locks` every minute |
| `console/inspire.rs` | `#[command("inspire")]` prints `Inspiring` quote |
| `console/cleanup.rs` | `#[command("studio:cleanup-locks")]` calls `actions::studio::locks::cleanup_expired_locks` and processes pending tree operations, prints counts in Arabic |
| `events/mod.rs` | Starter `ExampleEvent { id: u64 }` deriving `Event` |
| `listeners/mod.rs` | Starter `handle_example` listener logging event id via `tracing::info!` |
| `testing.rs` | Test builder, `entity_rust_test` guard, environment overrides, DB URL lookup from env/.env.testing/.env, unit tests for name parsing/guard |

### Models (`src/models/`)

Each file holds model struct, enums/factories and (for user/comment/note) policies. See [Database](database.md) and [Database schema reference](database-schema.md) for columns.

| File | Public types and notable behavior |
| --- | --- |
| `user.rs` | `UserRole` (12 roles, weights, labels, sectors, capability helpers), `User` (auth, profile, last studio fields), `UserPolicy` (14 operations + immutable audit abilities), `UserFactory` (`with_role`, `super_admin`, `inactive`) |
| `book.rs` | `BookStatus`, `Book` (relations authors/categories/tags/bookers), `Book::is_visible`, `unique_slug`, factory |
| `manuscript.rs` | `ManuscriptStatus`, `CompletenessStatus`, `Manuscript` (book, versions, relations), `unique_slug`, factory |
| `audio.rs` / `video.rs` | `Audio`/`Video` with media fields/relations, base self-relation (`base_audio`/`base_video`), `keep_priority`, video `animated_preview_path`, import-only `folder`/`file_last_modified_at`, `unique_slug`, factories |
| `author.rs` / `publisher.rs` / `booker.rs` | `Author`, `Publisher`, `BookerType`/`Booker`; slug helpers; publisher/shelf version relation |
| `category.rs` / `topic.rs` | Tree models with parent/children, slug helpers, relation descriptors |
| `series.rs` / `collection.rs` | Series tree (`parent`/`children`, `kind`) and collection grouping models with `Seriable`/`Collectable` relations, counts, slug helpers |
| `tag.rs` / `language.rs` / `shelf.rs` | Tag (`tag_type` stored as `type`), `LanguageDirection`/`Language`, `Shelf`; no soft delete |
| `version.rs` | `OcrStatus`, `Version` polymorphic edition with publisher/language/shelf |
| `content_node.rs` | `StudioEntityType`, `ContentNodeKind`, `ContentTranscriptionStatus`, `ContentNode` (tree node content/stats/metadata), factory |
| `node_revision.rs` | `NodeRevision` milestone snapshot, `is_content_revision` condition, factory |
| `locks.rs` | `LOCK_TTL_SECONDS = 45`, `LOCK_HEARTBEAT_SECONDS = 30`, `StudioLock`, `DocumentLock` with `is_expired`/`is_held_by`, factories |
| `comment.rs` / `note.rs` | `CommentStatus`/`Comment`/`CommentPolicy`, `NoteHighlightColor`/`Note`/`NotePolicy`, factories |
| `activity.rs` / `deletion.rs` | Read-only audit/deletion models and factories |
| `reading_position.rs` | Per-user/entity reading position model and factory |
| `media.rs` | `MediaStatus` (6), `TranscriptionStatus` (4) shared enums |
| `relations.rs` | Morph descriptors/join rows: `Authorable`, `Categorizable`, `Tagging`, `Bookable`/`BookableRole`, `Seriable`, `Collectable`, `VersionableEntity`, `InteractionEntity` with `exists`/`type_label` |

### Actions (`src/actions/`)

| File | Key functions |
| --- | --- |
| `studio/editor.rs` | `StudioEntity` wrapper/resolution (`resolve_entity`, `resolve_entity_by_id`, `resolve_entity_or_fail`), `StudioEntityProps`, `nodes_for` (media sorted by start time then order), `find_node` (UUID or slug), `render_node`, `branch_content`, `aggregate_content`, `SaveMode`, `SavePayload`, `save_node` (lock assertion, text/stats/hash/metadata, revision), `create_milestone`, `version_summaries`/`count_versions`/`find_version`/`latest_version`/`restore_payload`, `allowed_node_types` |
| `studio/full_save.rs` | `save_full`, `parse_markers`, marker attribute parsing/trimming, hash conflict checks, transaction rollback |
| `studio/locks.rs` | Node/document lock acquire/heartbeat/release/assert, `LockFailure`/`LockConflict`, `cleanup_expired_locks` (SQL `cleanup_orphaned_locks()` + document lock delete) |
| `studio/segments.rs` | `create_segment`, `update_segment`, `destroy_segment` (media-only validation, time bounds, slug/order, resequencing, soft delete) |
| `reader.rs` | `ReaderNode`, `ReaderSibling`, `hierarchy`, `manuscript_pages`, `can_read`, `position_for`, `save_position` |
| `manuscript_viewer.rs` | `ViewerManuscript`/`ViewerPage`, `siblings_for` (same `work_code`, visibility/restriction), page image fallback/stream URL mapping |
| `dashboard/stats.rs` | `stats()` flat KPI map, `status_meta()`, `asset_statuses()`, status values/helpers, studio status constants |
| `dashboard/cockpit.rs` | `CockpitFilters`, `Cockpit` and row/page structs, filtered/paginated asset queries, search/sort/category filters, recent users/activities, deletions (retention days), taxonomy/studio/version lists, `db_columns` allow-listed raw columns |
| `system/commands.rs` | `SystemCommand` whitelist enum (`cache:clear`, `migrate:status`, `route:list`, `db:seed`, `inspire`), parse/run, `CommandOutput`, migration status formatting, route table formatting; unit test for whitelist |
| `system/mod.rs` | `sandbox_root()` (`storage/app`), `DirectoryEntry`/`DirectoryListing`, `list_directory` canonicalization/lexical guards, entry metadata/size, symlink escape filtering |

### HTTP handlers (`src/http/handlers/`)

- `mod.rs` — module exports.
- `auth/login.rs`, `auth/register.rs`, `auth/mod.rs` — session login/register/logout.
- `dashboard.rs` — user dashboard and admin cockpit.
- `options.rs` — select/entity option builders.
- `uploads.rs` — entity asset uploads (`ImageUpload`, `PdfUpload`, `AudioUpload`, `VideoUpload`, `StoredUpload`).
- `media.rs` — `/stream/*` audio/video/image file streaming with safe path/canonical checks, fallback prefixes, default MIME, cache headers; unit tests for relative safety.
- `search.rs` — global catalog search.
- `reader.rs` — public/auth reader page, book reader, entity search, reading position save.
- `manuscript_viewers.rs` — manuscript viewer page props/restrictions.
- `studio/` — `editor.rs` (show/save/full-save/versions/show_version/restore, props/input structs), `nodes.rs`, `segments.rs`, `locks.rs`, `book_contents.rs`, `uploads.rs`, `responses.rs` (`lock_conflict`, `status_json`), `mod.rs` (`resume`).
- Resource CRUD modules: `books.rs`, `manuscripts.rs`, `audios.rs`, `videos.rs`, `authors.rs`, `publishers.rs`, `bookers.rs`, `categories.rs`, `topics.rs`, `series.rs` + `series/entities.rs`, `collections.rs` + `collections/entities.rs`, `tags.rs`, `languages.rs`, `shelves.rs`, `comments.rs`, `notes.rs`.
- Bulk/extra deletions: `author_bulk_deletions.rs`, `author_restorations.rs`, `author_force_deletions.rs`, `category_bulk_deletions.rs`, `publisher_bulk_deletions.rs`, `topic_bulk_deletions.rs`, `series_bulk_deletions.rs`, `tag_bulk_deletions.rs`, `language_bulk_deletions.rs`, `shelf_bulk_deletions.rs`, `booker_bulk_deletions.rs`.
- Audit/read-only: `activities.rs`, `deletions.rs`.
- System tools: `system.rs` (whitelisted command endpoint, sandbox file browser endpoint, super-admin recheck).

## Frontend source map (`resources/`)

- `resources/views/app.html` — Inertia HTML root, RTL/Cairo/theme script/Vite tags.
- `resources/css/app.css` — Tailwind v4 entry.
- `resources/js/app.ts` — Inertia client bootstrap.
- `resources/js/ownershipMap.ts` — ownership domain map, allowed imports, naming patterns, legacy exceptions.
- `resources/js/layouts/` — `AppLayout`, `AppNavbar`, `AppSidebar`, `GlobalSearch`, `ThemeToggle`, `UserMenu`, `navigation.ts`.
- `resources/js/pages/` — page components by feature; `AdminDashboard/` cockpit shell/views/assets; `Studio/` workspace; `Reader/Show.vue`; `Manuscripts/Viewer.vue`; auth/dashboard/search/error and resource CRUD pages.
- `resources/js/components/` — `editor/` (Tiptap surface/extensions/toolbar/footnotes/heritage/drag/commands/export/fullView), `player/`, `reader/`, `manuscripter/`, `table/`, `shared/`, `resources/`.
- `resources/js/composables/` — shared store/HTTP/table helpers and domain stores/contracts for studio/editor/player/reader/manuscripter/cockpit.
- Tests alongside modules under `__tests__/` (186 files) plus `resources/js/__tests__/architecture.test.ts`.

## Tests map (`tests/`)

`smoke.rs`, `auth.rs`, `rbac.rs`, `schema.rs`, `seeders.rs`, `dashboard.rs`, `system.rs`, `search.rs`, `reader.rs`, `media.rs`, `uploads.rs`, `studio.rs`, `studio_locks.rs`, `segments.rs`, `versions.rs`, plus per-resource `books.rs`, `manuscripts.rs`, `audios.rs`, `videos.rs`, `authors.rs`, `publishers.rs`, `bookers.rs`, `categories.rs`, `topics.rs`, `series.rs`, `collections.rs`, `tags.rs`, `languages.rs`, `shelves.rs`, `comments.rs`, `notes.rs`, `activities.rs`, `deletions.rs`. Fixture: `tests/fixtures/bcrypt.json` (password + compatible bcrypt hashes).
