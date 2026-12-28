# Routes

[Back to documentation index](README.md)

Routes are registered in `src/routes/web.rs`; `src/app.rs` adds the web route set and health endpoint `/up`; Laravel for Rust auto-registers `/_workflow/resume`. For field-level contracts see [HTTP handler reference](handler-reference.md). Live table: `laravel route:list` (options `--path`, `--handler`, `--method`, `--middleware`, `--json`).

## Registration order and middleware

Order matters in `web.rs`:

1. `/` redirect -> `/login`.
2. Public `/stream/audio|video|image/{*path}` file routes.
3. Guest auth pages under `RedirectIfAuthenticated`.
4. Logout `POST /logout` under `Authenticate`.
5. Main authenticated group `Authenticate` + `ensure_user_is_active` containing:
   - dashboard/search/uploads;
   - authenticated reader routes (`/reader/{type}/{slug}/search`, `/api/reader/position`, `/books/{book}/reader/{child_id?}`);
   - custom bulk/restore/force-delete/attach routes before `resource!` macros where needed;
   - all resource CRUD routes;
   - audit group (`super_admin,system_auditor`);
   - studio group (`transcriber,editor,chief_editor,super_admin`);
   - super-admin cockpit/system group (`super_admin`).
6. Public `/reader/{entity_type}/{slug}/{child_id?}` registered after the authenticated group so `/reader/{type}/{slug}/search` matches the search route first.
7. Fallback `/{fallback}` -> 404.

Framework `web` middleware includes appended `HandleInertiaRequests` (shared props, encrypted history, error page). Upload route middleware applies `LimitUploads::megabytes(3)` to covers/logos/thumbnails, `55` to books/manuscripts/audios, `105` to video, and `12` to studio attachments. Entity uploads authorize `upload_media`; login/register POST routes are rate limited (`Throttle::per_minute(5)`/`10`). Route role checks are layered with handler policies; see [Access control](access-control.md).

## General routes

| Method | URI | Handler/behavior | Middleware |
| --- | --- | --- | --- |
| ANY | `/` | `302` redirect `/login` | web |
| GET | `/up` | Health endpoint | registered in `src/app.rs` |
| GET/POST/HEAD | `/_workflow/resume` | `laravel::url::accept` (framework; no app workflow definitions) | framework |
| GET/HEAD | `/{fallback}` | 404 closure | web |

## Public media and reader routes

| Method | URI | Handler | Notes |
| --- | --- | --- | --- |
| GET/HEAD | `/stream/audio/{*path}` | `media::audio` | Media root stream; fallback prefix `imports/`, default MIME `audio/mpeg` |
| GET/HEAD | `/stream/video/{*path}` | `media::video` | Fallback prefix `videos/`, default `video/mp4` |
| GET/HEAD | `/stream/image/{*path}` | `media::image` | Fallback prefix `images/`, default `image/jpeg` |
| GET/HEAD | `/reader/{entity_type}/{slug}/{child_id?}` | `reader::show` | Public reader; restricted entities 404 unless viewer permitted |

All `/stream/*` routes are public; path safety/canonical checks block traversal and symlink escape; `File` supports range requests and cache headers.

## Auth routes

| Method | URI | Handler | Middleware |
| --- | --- | --- | --- |
| GET/HEAD | `/login` | `login::show` | `RedirectIfAuthenticated` |
| POST | `/login` | `login::store` | `RedirectIfAuthenticated` |
| GET/HEAD | `/register` | `register::show` | `RedirectIfAuthenticated` |
| POST | `/register` | `register::store` | `RedirectIfAuthenticated` |
| POST | `/logout` | `login::destroy` | `Authenticate` |

## Authenticated app and reader APIs

| Method | URI | Handler | Notes |
| --- | --- | --- | --- |
| GET/HEAD | `/dashboard` | `dashboard::show` | `Dashboard` |
| GET/HEAD | `/search` | `search::show` | Global search `q` max 100 |
| GET/HEAD | `/reader/{entity_type}/{slug}/search` | `reader::search` | Entity content search `q` max 200 |
| POST | `/api/reader/position` | `reader::save_position` | Upsert reading position |
| GET/HEAD | `/books/{book}/reader/{child_id?}` | `reader::book_show` | Book reader by slug; authenticated |
| POST | `/uploads/covers` | `uploads::cover` | Image upload |
| POST | `/uploads/logos` | `uploads::logo` | Image upload |
| POST | `/uploads/thumbnails` | `uploads::thumbnail` | Image upload |
| POST | `/uploads/books` | `uploads::book` | PDF upload; 55 MB limit |
| POST | `/uploads/manuscripts` | `uploads::manuscript` | PDF upload; 55 MB limit |
| POST | `/uploads/audios` | `uploads::audio` | MP3/WAV upload; 55 MB limit |
| POST | `/uploads/videos` | `uploads::video` | MP4/MOV/AVI upload; 105 MB limit |

### Library resource routes

Each base path below exposes standard resource routes expanded as:

`GET /<base>` -> `index`, `GET /<base>/create` -> `create`, `POST /<base>` -> `store`, `GET /<base>/{param}` -> `show`, `GET /<base>/{param}/edit` -> `edit`, `PUT|PATCH /<base>/{param}` -> `update`, `DELETE /<base>/{param}` -> `destroy`.

| Base path | Handler module | Extra routes beyond standard CRUD | Authorization summary |
| --- | --- | --- | --- |
| `/categories` | `categories` | `POST /categories/bulk-destroy` (`category_bulk_deletions::store`) | create/edit/store/update `curate_metadata`; destroy/bulk `soft_delete_records`; show/index auth; soft delete |
| `/authors` | `authors` | `POST /authors/bulk-destroy` (`author_bulk_deletions::store`), `POST /authors/{author}/restore` (`author_restorations::store`, `soft_delete_records`), `DELETE /authors/{author}/force-delete` (`author_force_deletions::destroy`, handler `is_super_admin`) | same; restore soft-deletes back; force delete hard + super admin only |
| `/books` | `books` | `POST /books/{book}/restore` (`books::restore`, `soft_delete_records`) | create/edit/store/update `curate_metadata`; destroy/restore `soft_delete_records`; show/index/edit/update check restricted access; soft delete |
| `/manuscripts` | `manuscripts` | `GET /manuscripts/{manuscript}/viewer/{child_id?}` (`manuscript_viewers::show`), `POST /manuscripts/{manuscript}/restore` (`manuscripts::restore`, `soft_delete_records`) | same; viewer checks visibility/restricted 403; soft delete |
| `/audios` | `audios` | `POST /audios/{audio}/restore` (`audios::restore`, `soft_delete_records`) | same as books; restricted show 403; soft delete |
| `/videos` | `videos` | `POST /videos/{video}/restore` (`videos::restore`, `soft_delete_records`) | same as books; restricted show 403; soft delete |
| `/publishers` | `publishers` | `POST /publishers/bulk-destroy` | create/edit/update `curate_metadata`; destroy/bulk `soft_delete_records`; soft delete |
| `/topics` | `topics` | `POST /topics/bulk-destroy` | same as categories; soft delete |
| `/series` | `series` | `POST /series/bulk-destroy`, `POST /series/{series}/entities` (`series::entities::store`) | CRUD policies; attach authorizes `curate_metadata`; soft delete |
| `/collections` | `collections` | `POST /collections/{collection}/entities` (`collections::entities::store`) | CRUD policies; attach authorizes `curate_metadata`; soft delete |
| `/tags` | `tags` | `POST /tags/bulk-destroy` | CRUD policies; destroy/bulk hard delete |
| `/languages` | `languages` | `POST /languages/bulk-destroy` | CRUD policies; destroy/bulk hard delete |
| `/shelves` | `shelves` | `POST /shelves/bulk-destroy` | CRUD policies; destroy/bulk hard delete |
| `/bookers` | `bookers` | `POST /bookers/bulk-destroy` | create/edit/update `curate_metadata`; destroy/bulk `soft_delete_records`; soft delete |
| `/comments` | `comments` | — | create any authenticated active user; edit/update/destroy `CommentPolicy` author or super admin; soft delete |
| `/notes` | `notes` | — | create `save_research_notes`; edit/update/destroy `NotePolicy` author or super admin; index/show visibility/private enforcement; soft delete |

Route parameter binding uses route-model binding per resource (`{book}`, `{manuscript}`, etc.); the route handler reference documents exact loaded relations and validation fields.

### Audit routes

Group middleware: `ensure_user_has_role("super_admin,system_auditor")`.

| Method | URI | Handler |
| --- | --- | --- |
| GET/HEAD | `/activities` | `activities::index` |
| GET/HEAD | `/activities/{activity}` | `activities::show` |
| GET/HEAD | `/deletions` | `deletions::index` |
| GET/HEAD | `/deletions/{deletion}` | `deletions::show` |

Read-only: no write routes for either model.

## Studio routes

Group middleware: `ensure_user_has_role("transcriber,editor,chief_editor,super_admin")`.

| Method | URI | Handler | Notes |
| --- | --- | --- | --- |
| GET/HEAD | `/studio/resume` | `studio::resume` | Last position or first visible book/dashboard |
| POST | `/studio/uploads` | `studio::uploads::store` | Attachment upload; `transcribe_in_studio`; max 10240 KB; MIME allowlist jpg/jpeg/png/webp/gif/pdf/docx |
| GET/HEAD | `/studio/{type}/{slug}/{child_id?}` | `studio::editor::show` | Render studio page (`type` book/manuscript/audio/video; `child_id` node UUID/slug or `full`) |
| POST | `/studio/{type}/{slug}/save` | `studio::editor::save_full` | Full-document save |
| POST | `/studio/{type}/{slug}/{child_id}/save` | `studio::editor::save` | Single-node save; `child_id="full"` delegates to full save |
| GET/HEAD | `/studio/{type}/{slug}/{child_id}/versions` | `studio::editor::versions` | Revision summaries JSON |
| GET/HEAD | `/studio/{type}/{slug}/{child_id}/versions/{version_number}` | `studio::editor::show_version` | Revision snapshot JSON |
| POST | `/studio/{type}/{slug}/{child_id}/versions/{version_number}/restore` | `studio::editor::restore` | Restore revision; requires node lock |
| POST | `/studio/{type}/{slug}/nodes` | `studio::nodes::store` | Create node (allowed kind/parent/time checks) |
| POST | `/api/book-children/{id}/save` | `studio::book_contents::save` | Save visible content node by UUID |
| POST | `/api/book-children/{id}/restore/{version?}` | `studio::book_contents::restore` | Restore revision or latest |
| POST | `/api/segments` | `studio::segments::store` | Create media segment (`201`) |
| PUT | `/api/segments/{id}` | `studio::segments::update` | Update segment |
| DELETE | `/api/segments/{id}` | `studio::segments::destroy` | Soft-delete segment |
| POST | `/api/studio/locks` | `studio::locks::acquire_studio_lock` | Acquire/renew node lease |
| POST | `/api/studio/locks/{node_id}/heartbeat` | `studio::locks::heartbeat_studio_lock` | Renew node lease |
| DELETE | `/api/studio/locks/{node_id}` | `studio::locks::release_studio_lock` | Release node lease (`204`) |
| POST | `/api/document-locks` | `studio::locks::acquire_document_lock` | Acquire/renew document lease |
| POST | `/api/document-locks/{entity_type}/{entity_id}/heartbeat` | `studio::locks::heartbeat_document_lock` | Renew document lease |
| DELETE | `/api/document-locks/{entity_type}/{entity_id}` | `studio::locks::release_document_lock` | Release document lease (`204`) |

All studio handlers also require active account via parent group; attachment validation adds `transcribe_in_studio`; storage writes/reads in lock saves enforce token ownership and transaction locking. Detailed payloads/status codes: [Studio](studio.md).

## Super-admin cockpit and system routes

Group middleware: `ensure_user_has_role("super_admin")`.

| Method | URI | Handler | Notes |
| --- | --- | --- | --- |
| GET/HEAD | `/superadmin/dashboard` | `dashboard::admin` | Cockpit page with `CockpitFilters` |
| ANY | `/system/commands` | `302` redirect `/superadmin/dashboard#commands` | Legacy link redirect |
| POST | `/api/system/run-command` | `system::run_command` | Whitelisted command (cache:clear, migrate:status, route:list, db:seed, inspire); handler rechecks `can_manage_system()` |
| POST | `/api/system/list-files` | `system::list_files` | Sandboxed `storage/app` listing; handler rechecks `can_manage_system()` |

## Route-level notes

- Resource route names (`books::show`, etc.) are referenced by `redirect!` macros in handlers; URL parameters for standard resources bind by model key.
- `/books/{book}/reader/{child_id?}` resolves `{book}` by **slug** in `reader::book_show`, despite the parameter name; unknown slug returns 404.
- Public reader `/reader/{entity_type}/{slug}` resolves visible entity by slug and optional `child_id` by node UUID or slug; restricted denial returns 404.
- Unknown `type`/`entity_type` values in studio/reader/system lock paths return 404/422 per handler (`parse_entity_type` aborts 404; lock route entity id parse aborts 422).
- For exact input validation, query defaults, flash messages, and JSON response fields see [HTTP handler reference](handler-reference.md).
