# Library and Catalog

[Back to documentation index](README.md)

The library consists of four archivable content entities (books, manuscripts, audios, videos), supporting authority/taxonomy resources, interaction records (comments/notes), audit views, global search, and entity uploads. For every validation field and flash message see [HTTP handler reference](handler-reference.md).

## Handler conventions

All library routes are in the authenticated + active account group (`Authenticate`, `ensure_user_is_active`). Handlers in `src/http/handlers/` share these patterns:

- `index` filters `is_visible()` (except hard-deleted tables that lack `deleted_at`), supports `q` search with `max_length(100)`, orders deterministically (usually title/name + id), paginates, and renders an Inertia index with paginator + `filters`.
- `create`/`edit` run `user.authorize(UserPolicy::curate_metadata, ())` and supply option lists from `options.rs`.
- `store`/`update` request structs use `#[validate(authorize(UserPolicy::curate_metadata))]`, validate fields/existence/uniqueness, fill the model (update via `Sometimes<T>` so omitted fields are untouched), sync author/category relations only when provided, and redirect with an Arabic flash `status`.
- `show` checks visibility (`404` for soft-deleted rows) and, for restricted content entities, returns `403` unless `can_view_restricted()`.
- `destroy` authorizes `soft_delete_records`; sets `deleted_at` on soft-deletable tables or hard-deletes tags/languages/shelves.
- List/options/filter helpers: `author_options`, `category_options`, `book_options`, `series_options`, `audio_options`, `video_options`, `content_entity_options`, `entity_options`, `status_options`.

## Core content entities

| Entity | Table/model | Statuses | Filters / search (`index`) | Ordering / page size | Extra behavior |
| --- | --- | --- | --- | --- | --- |
| Books (`/books`) | `books` / `Book` | `BookStatus`: `draft`, `transcribed`, `verified`, `revised`, `curriculum`, `scholarly`, `published` | `q`: title, subtitle, isbn, author | title, id / 12 | Morph authors/categories/tags/bookers; `show` loads authors + visible categories; restricted 403; soft delete |
| Manuscripts (`/manuscripts`) | `manuscripts` / `Manuscript` | `ManuscriptStatus`: `draft`, `typeset`, `collated`, `edited`, `published`; `CompletenessStatus`: `complete`, `fragment`, `incomplete_beginning`, `incomplete_end`, `mutilated` | `q`: title, original_title, work_code, catalog_number, scribe, repository, shelf_mark; `status` | title, id / 12 | Optional book; `work_code` groups copies of the same work; `copy_symbol` unique per `work_code` including soft-deleted rows; codicology fields; `show` loads book + visible versions w/ publisher/language/shelf ordered by edition; viewer route; soft delete |
| Audio (`/audios`) | `audios` / `Audio` | `MediaStatus`: `draft`, `transcribed`, `verified`, `revised`, `curriculum`, `published`; `TranscriptionStatus`: `not_started`, `in_progress`, `reviewed`, `final` | `q`: title, subtitle, event_code, speaker, event_name, description; `status` | title, id / 12 | Optional book/series and `base_audio`; `event_code` groups recordings of the same event; `copy_symbol` unique per `event_code` including soft-deleted rows; `keep_priority`; import-only folder/file last modified; media/transcription fields; `show` loads authors, visible categories, visible book/series/base; segments + player; soft delete |
| Video (`/videos`) | `videos` / `Video` | Same as audio | Same as audio | title, id / 12 | Optional audio/book/series and `base_video`; `event_code` groups recordings of the same event; `copy_symbol` unique per `event_code` including soft-deleted rows; `keep_priority`, `animated_preview_path`; import-only folder/file last modified; resolution/codecs/counters; same relations/player/segments; soft delete |

### Form-input boundaries

The manuscripts index trims `q`; a term longer than 100 characters is returned in `validation_error` with an empty result page instead of being rejected or silently dropped. The last searched term is echoed in `filters.q`.

The model/database contain more fields than create/update handlers expose. Examples (verified from input structs):

- Books: handlers accept title/subtitle/original_title, isbn, free-text author & death year, volumes/pages, status, restricted/featured, DDC/LC, abstract/description, cover/file paths, author_ids/category_ids. They do **not** accept language IDs, license/copyright, metadata, counters, created/reviewed user IDs. `volumes_count` defaults 1 (`one_volume`).
- Manuscripts: accept codicological/text fields listed in handler reference, `copy_symbol` (optional max 20; trimmed, blank -> NULL; exact-match unique per non-empty `work_code` including soft-deleted rows), author/category relations, status/completeness, restricted/verified flags. Width/height dimensions, language/composite/base manuscript links, IIIF manifest, codicological JSON, metadata, counters, created/collated users are model/DB fields not in form input.
- Audios: accept media metadata/recording fields, `copy_symbol` (same rules, unique per non-empty `event_code`), book/series, transcription status, authors/categories, `base_audio_id`, `keep_priority`. `content_type` defaults `"lecture"`, format `"mp3"`, channels `"mono"`, duration 0, transcription `not_started`, keep priority 1. `folder` and `file_last_modified_at` are import-only provenance columns, not form inputs (shown read-only on Show).
- Videos: similar plus `copy_symbol` (same rules, unique per non-empty `event_code`), resolution/pixels/codecs/thumbnail/audio_id, `base_video_id`, `keep_priority`, `animated_preview_path`; format default `"mp4"`. `folder` and `file_last_modified_at` are import-only provenance columns, not form inputs (shown read-only on Show). Counters, waveform/checksum/external IDs, completion fields, license fields not exposed by form input.

Slug generation uses `Model::unique_slug(title|name)` scanning all rows including soft-deleted, appending `-1`, `-2`, …. On update slugs are not regenerated.

## Supporting resources

| Resource | Key behavior | Filters / page / options | Delete behavior |
| --- | --- | --- | --- |
| Authors (`/authors`) | Biographical authority; `show` adds counts for books/manuscripts/audios/videos; restore (`soft_delete_records`); force-delete super-admin only hard delete | `q`: full_name/famous_name/bio; full_name order / 12 | Soft delete + bulk soft delete |
| Publishers (`/publishers`) | Publishing house fields; show renders publisher only (no eager versions) | `q`: name; name order / 12 | Soft delete + bulk |
| Bookers (`/bookers`) | Contributor type enum; index/show counts across four content types | `q`: name/full_name/country; `booker_type`; name,id / 12 | Soft delete + bulk |
| Categories (`/categories`) | Trigger-maintained ltree path/depth; parent tree; update rejects self/descendant moves; show counts/loads visible content + parent/children | `q`: name/description; order_index,name / 20; options exclude self on edit | Soft delete + bulk |
| Topics (`/topics`) | Parent tree; update rejects self/descendant; belongs-to-many books; show visible books/parent/children | `q`: name/description; name / 12; options exclude self | Soft delete + bulk |
| Series (`/series`) | Self-parent tree (`parent_id`/`kind`); update rejects self/descendant moves; optional author; links content via `seriables` with nullable position; show loads visible parent/children; attach endpoint | `q`: title/description; order_column,title / 15; edit parent options exclude self/descendants | Soft delete + bulk |
| Collections (`/collections`) | Owner set to creator; `is_public`; links content via `collectables` with order/added_at; attach endpoint; update redirects index | `q`: name/description; name / 15 | Soft delete + bulk |
| Tags (`/tags`) | `tag_type` defaults `general`; counts content; no timestamps update? (model has created/updated) | `q`: name/tag_type; optional `tag_type`; name,id / 30 | **Hard delete** + bulk hard delete |
| Languages (`/languages`) | Code/name unique; direction enum; `show` reports usage counts (books original/translation, manuscripts, audios, videos) | `q`: name_arabic/name_native/code; `direction`; name_arabic,id / 20 | **Hard delete** + bulk hard delete |
| Shelves (`/shelves`) | Library/hall/cabinet/shelf_number unique; `show` loads visible versions w/ publisher ordered newest | `q`: name/library_name/shelf_number; name,id / 20 | **Hard delete** + bulk hard delete |
| Versions | Model/table for editions; displayed on manuscript show, shelf show, and cockpit; no standalone CRUD routes | — | Soft delete column exists; no app destroy route |

### Hierarchy and attachment invariants

- **Categories/topics/series cycle guard:** update checks parent_id != self and walks ancestors up to 100 steps via `descends_from`; if loop limit reached the move is refused as a safety measure. Category `path`/`depth` maintained by DB trigger `trg_sync_category_path`; topic tree only has parent relation in Rust model, with `path` column/index present in schema (no app trigger code for topics); series tree also uses `parent`/`children` with `kind`.
- **Series attachment** (`POST /series/{series}/entities`): body `entity_type` (book/manuscript/audio/video), `entity_id`, optional `position` (min 0; omitted stores `NULL`/undecided, no auto default). Target must be visible; duplicate returns success with `"العنصر مضاف إلى السلسلة مسبقاً."`; new attach stores `Seriable { position }` and increments `items_count`; response `{success, entity_id, series_id, message}`.
- **Collection attachment** (`POST /collections/{collection}/entities`): body `entity_type`, `entity_id`; order always `items_count+1`, `added_at=now`; duplicate message `"العنصر مضاف إلى المجموعة مسبقاً."`; increments `items_count`; response includes `collection_id`.
- **No detach/reorder endpoints** are registered for series/collection entities; indexes/tables support ordering fields, but handlers only attach and increment counters.

## Comments and notes

### Comments (`/comments`)

- Visible comments list paginated 10 ordered newest first (`created_at desc, id desc`), filtered by `q` (content contains) and `status: CommentStatus`.
- Create form available to any active authenticated user; props include statuses, `entity_options()` (visible four content types + content nodes), and `comment_options()` (visible comments newest first with author + 80-char excerpt).
- `NewComment` requires content, entity_type (max 50), entity_id; optional parent_id (exists), anchor_id max 100. Store parses `MorphType<InteractionEntity>`, verifies visible target via `InteractionEntity::exists`, and verifies parent comment is visible and belongs to same entity; fails with validation errors otherwise.
- `CommentPolicy` update/delete: author or super admin. Update accepts content required, status, is_internal (both `Sometimes`). Destroy soft-deletes.
- `is_internal` is persisted/editable on update but not filtered out of index/show for regular authenticated users in current code.

### Notes (`/notes`)

- List paginated 10 newest first; non-super-admin sees `is_private=false OR user_id=current`; search `content`/`highlight_text`; optional `highlight_color`.
- Create requires `save_research_notes` (non-guest authenticated). `NewNote` requires content/entity_type/entity_id; optional node_id (exists content_nodes), anchor_id max 100, highlight_text, highlight_color default yellow, is_private default true; target entity must exist visibly.
- `show` returns 404 for private notes unless owner or super admin; loads user, entity, visible node.
- `NotePolicy` update/delete: author or super admin. Update accepts content required, highlight_text/highlight_color/is_private `Sometimes`; destroy soft-deletes.
- Frontend pages: `Notes/*` CRUD and `Comments/*` CRUD under `resources/js/pages/`.

## Audit and deletions views

- Routes `/activities*` and `/deletions*` require `super_admin` or `system_auditor`.
- `activities::index` query: `search` max 100 (description contains OR user name contains), `activity_type` max 100 filter; eager user; newest first; paginate 20. `deletions::index`: `search` max 100 (reason or user name contains); eager user; newest `deleted_at`; paginate 20.
- Show handlers load `user` and render `Activities/Show`, `Deletions/Show`.
- **No write routes/handlers** create `Activity` or `Deletion` records. Seeders populate sample rows; soft deletes in resource handlers update `deleted_at` directly without snapshotting into `deletions` (tests assert activities/deletions have no write routes).

## Global search

`GET /search?q=<term>` (authenticated):

- `SearchFilters.q` default `""`, max length 100; term trimmed; empty returns six empty groups.
- Each group searches visible rows with `contains` and limit 5 ordered by display title/name:
  - `books`: title
  - `manuscripts`: title
  - `audios`: title
  - `videos`: title
  - `authors`: full_name
  - `series`: title
- Hits serialize as `{ id, title }`; page `Search/Index` shows grouped results with links to `/<group>/<id>` (note: not `/reader` links). Search is title/name-only, not full-text content; in-entity content search is in [Reader and media](reader-and-media.md#in-entity-search).

## Uploads and files

All upload endpoints require active authenticated user and `UserPolicy::curate_metadata` validation. Files store on framework `public` disk (root `storage/app/public`) in the listed directory; JSON response `StoredUpload { url, path, mime, size, name }`.

| Endpoint | Input rules | Stored dir | Route limit |
| --- | --- | --- | --- |
| `POST /uploads/covers` | required file image max 2048 KB; `upload_media` | `covers` | `LimitUploads` 3 MB |
| `POST /uploads/logos` | same | `logos` | `LimitUploads` 3 MB |
| `POST /uploads/thumbnails` | same | `thumbs` | `LimitUploads` 3 MB |
| `POST /uploads/books` | file mimes `pdf`, max 51200 KB; `upload_media` | `books` | `LimitUploads` 55 MB |
| `POST /uploads/manuscripts` | file mimes `pdf`, max 51200 KB; `upload_media` | `manuscripts` | 55 MB |
| `POST /uploads/audios` | file mimes `mp3`,`wav`, max 51200 KB; `upload_media` | `audio` | 55 MB |
| `POST /uploads/videos` | file mimes `mp4`,`mov`,`avi`, max 102400 KB; `upload_media` | `videos` | 105 MB |

- Frontend `resourceUpload.ts` client validation constants: images max 2048 KB / mime list including jpeg/png/webp/gif/bmp; PDF max 51200 KB; audio max 51200 KB; video max 102400 KB; `uploadResourceFile` uses XHR for progress/abort and sends CSRF header. Server validation is authoritative (server image validator may accept formats beyond client list).
- `FileUploadField.vue` displays upload field with progress; CRUD forms persist returned path values into entity fields (`cover_path`, etc.).
- Studio attachment endpoint `POST /studio/uploads` is separate (studio roles + `transcribe_in_studio`, MIME allowlist jpg/jpeg/png/webp/gif/pdf/docx max 10240 KB, stored `uploads/{user_id}`, route `LimitUploads` 12 MB); see [Studio](studio.md#studio-uploads).

## Boundaries and placeholders

- `.env.example` includes Resend/Telnyx/Slack/AWS settings; no application mail/SMS/Slack/AWS handlers exist under `src/`.
- `Version` has no CRUD UI/routes; edition records are seeded/read via manuscript, shelf, and cockpit views.
- Soft-deleted records are hidden from standard library lists/options (`is_visible`) and return 404 on show/edit/update/destroy.
- Bulk delete routes exist only for categories, authors, publishers, topics, series, tags, languages, shelves, bookers (not books/manuscripts/audios/videos/comments/notes).
