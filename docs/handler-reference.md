# HTTP Handler Reference

[Back to documentation index](README.md)

This reference describes every HTTP handler contract in `src/routes/web.rs` and `src/http/handlers/`: query inputs, validation rules, authorization, loaded relations, side effects, redirects/flash messages, and JSON shapes. For endpoint ordering and middleware groups see [Routes](routes.md); for algorithms and invariants see [Library and catalog](library-and-catalog.md), [Studio](studio.md), and [Reader and media](reader-and-media.md).

## Shared conventions

- All routes below are web routes in the `web` middleware group (`HandleInertiaRequests` appended).
- Except public routes, handlers sit inside `Authenticate` + `ensure_user_is_active`, unless a narrower group is listed (studio, audit, super admin).
- Typed request bodies use `#[laravel::input]`; handlers receive `Valid<T>`. Invalid bodies fail validation; form flows redirect back with errors, while JSON clients receive a JSON error response through the framework error handler.
- Query structs use `#[laravel::query]`; `q` defaults to empty and is validated with `max_length(100)` on list endpoints.
- Inertia page responses name the Vue component with `inertia::render("Folder/Page", props)`. Redirects use `redirect!(handler, ...)` and often carry `with("status", "...")` rendered by `AppLayout`.
- Update structs use `Sometimes<T>` so omitted fields are not modified. Relation syncs (`author_ids`, `category_ids`) run only when the field is present in the update body.
- JSON clients (`fetch` based `useHttp`/`studioApi`) send `Accept: application/json`, `Content-Type: application/json`, and `X-XSRF-TOKEN` from the `XSRF-TOKEN` cookie.

## Public, auth, dashboard, and search

| Handler | Method/URI | Inputs / behavior |
| --- | --- | --- |
| root redirect | any `/` | Redirect to `/login` |
| health | `GET /up` | Framework health endpoint registered in `src/app.rs`; app boot checks DB with `SELECT 1` |
| `login::show` | `GET /login` | Renders `Auth/Login` with `login_url="/login"`, `status=null`; guest middleware |
| `login::store` | `POST /login` | `LoginForm`: `email` required email lowercased transform, `password` required (Password), `remember` bool default false. Invalid credentials add `email` validation error; frozen account rejected with Arabic validation error; success logs in, applies remember, redirects to intended URL or `/dashboard` |
| `register::show` | `GET /register` | Renders `Auth/Register` with `register_url`, `login_url` |
| `register::store` | `POST /register` | `RegisterForm`: `name` required max 255; `email` required email max 255 unique `users.email` lowercased; `password` required password confirmed. Creates user from defaults (`guest`, active), logs in, redirects `/dashboard` |
| `login::destroy` | `POST /logout` | Requires `Authenticate`; logs out, clears Inertia history, redirects `/` |
| `dashboard::show` | `GET /dashboard` | Requires `Authenticated<User>`; renders `Dashboard` with no page props (user comes from shared `auth`) |
| `dashboard::admin` | `GET /superadmin/dashboard` | `super_admin` route group; parses `CockpitFilters` and renders `AdminDashboard/Index` with full `Cockpit` props (see below) |
| `search::show` | `GET /search` | `SearchFilters { q default "", max_length(100) }`; trims `q`; empty returns empty groups; otherwise up to 5 visible matches per group using `contains`: books title, manuscripts title, audios title, videos title, authors full_name, series title; renders `Search/Index` with `term`, `results` |
| `uploads::cover/logo/thumbnail` | `POST /uploads/covers|logos|thumbnails` | `ImageUpload`: `file` required image max 2048 KB; authorize `curate_metadata`; store on public disk under `covers`/`logos`/`thumbs`; returns `StoredUpload` |
| `uploads::book/manuscript/audio/video` | `POST /uploads/books|manuscripts|audios|videos` | `PdfUpload`: PDF max 51200 KB; `AudioUpload`: mp3/wav max 51200 KB; `VideoUpload`: mp4/mov/avi max 102400 KB; authorize `curate_metadata`; route `LimitUploads` 55 MB for book/manuscript/audio and 105 MB for video; returns `StoredUpload` |

`StoredUpload` JSON: `{ url, path, mime: string|null, size: u64, name: string }`.

### Admin cockpit (`src/actions/dashboard/cockpit.rs`)

`CockpitFilters` query struct: `page` default 1 min 1, `per_page` default 25 min 1 (clamped to 1..100 in handler), optional `status`, `search`, `sort`, `direction`, `category` (UUID string).

- `search` trims and ignores empty.
- `status=all` or absent disables status filtering; an unknown status yields an empty status list (matches no rows).
- `sort`/`direction`: supported labels are Arabic strings `الأحدث`, `الأقدم`, `أبجدياً`, plus per-asset labels (books: `الصفحات`; manuscripts: `الأجزاء`, `رمز النسخة`; audios/videos: `المدة`, `رمز التسجيل`; authors: `الكتب`); `direction=asc|desc`, otherwise each sort's default is used; unknown sort falls back to newest first; stable order ends with primary key.
- Search columns per asset in cockpit:
  - books: title, author, isbn
  - manuscripts: title, scribe, catalog_number, original_title
  - audios/videos: title, event_code
  - authors: full_name, famous_name, bio
  - publishers: name
- Category filter applies to books, manuscripts, audios, videos via their `categories` relation.
- `Cockpit` props include: `stats` (KPI map from `stats.rs`: visible counts for books/manuscripts/audios/videos/authors/publishers/categories/collections/series/topics/comments, tags/users/activities/versions totals, soft-deleted total `deletions`, per-status counts, studio-by-status counts, book funnel `funnel_drafts/reviewed/scholarly/published`), `statusMeta` (label/color/group/weight per status), `assetStatuses`, `recentActivities`, `recentUsers`, paginated `books`, `manuscripts`, `audios`, `videos`, `authors`, `publishers`, `studioManuscripts`, `studioAudios`, `studioVideos`, lists `deletions`, `categories`, `tags`, `versions`, `studioBooks` (visible books excluding published status? `studio_books` uses studio statuses), `collections`, `series`, `topics`. Rows include both derived display fields and raw `db` column maps built from table column allow-lists in `cockpit.rs`; manuscript/audio/video rows and allow-lists include `copy_symbol`.

## Library resources

For every resource below, standard routes are `GET /<resource>`, `GET /<resource>/create`, `POST /<resource>`, `GET /<resource>/{id}`, `GET /<resource>/{id}/edit`, `PUT|PATCH /<resource>/{id}`, `DELETE /<resource>/{id}`. `create`/`edit` handlers call `user.authorize(UserPolicy::curate_metadata, ())`; store/update input structs also carry `#[validate(authorize(UserPolicy::curate_metadata))]`. `destroy` handlers call `user.authorize(UserPolicy::soft_delete_records, ())`. `show`/`index` only require authentication/active account unless noted.

### Books — `books.rs`

- **Index:** `q` max 100; filters visible rows by title/subtitle/isbn/author `contains`; orders `title`, `id`; paginate 12; props `books`, `filters`; component `Books/Index`.
- **Create:** props `statuses` (`BookStatus::ALL` with Arabic labels), `authors`, `categories`; component `Books/Create`.
- **NewBook fields:** `title` req max 500; `subtitle` max 500; `original_title` max 500; `isbn` max 20 unique `books.isbn`; `author` max 255; `author_death_hijri_year` 1..1500; `volumes_count` default 1 min 1; `pages_count` default 0 min 0; `status` default draft; `is_restricted` default false; `ddc_number` max 50; `lc_classification` max 50; `abstract_text`; `description`; `cover_path` max 1000; `file_path` max 1000; `is_featured` default false; `author_ids` default [] max 50 each exists authors; `category_ids` default [] max 50 each exists categories. (Other model columns like language IDs, license/copyright, metadata, counters are not part of this form input.)
- **Store:** slug from `Book::unique_slug(title)`; creates row from input; syncs authors/categories; redirects `Books/Show` with `"تم إنشاء الكتاب بنجاح"`.
- **Show:** `ensure_visible` (deleted -> 404); restricted books require `can_view_restricted()` else 403 `"هذا الكتاب مقيّد الوصول."`; loads authors and visible categories; component `Books/Show`.
- **Edit:** loads authors and visible categories; props `book`, `statuses`, `authors`, `categories`.
- **UpdateBook:** all NewBook fields as `Sometimes<T>`; `isbn` unique ignores current route `book`; relation IDs synced only if present; redirects show with `"تم تحديث الكتاب بنجاح"`.
- **Destroy:** soft-deletes (`deleted_at = now`); redirects index with `"تم حذف الكتاب بنجاح"`.
- **Restriction test expectation:** restricted books are hidden (403) from roles without clearance.

### Manuscripts — `manuscripts.rs`

- **Index:** `q` is trimmed (no input-validation rejection); `status: Option<ManuscriptStatus>`; terms longer than 100 characters (after trim, counted by characters) return props `validation_error = "كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف."` with an empty result page (no search executed); otherwise non-empty `q` searches title, original_title, work_code, catalog_number, scribe, repository, shelf_mark; `status` filters; order `title`, `id`; paginate 12; props `manuscripts`, `filters { q: trimmed, status }`, `validation_error`, `statuses`.
- **Create:** props statuses, completeness statuses, author/category/book options.
- **NewManuscript fields:** `title` req max 500; `original_title` max 500; `work_code` max 50; `copy_symbol` optional max 20; `status` default draft; `is_restricted` default false; `catalog_number` max 100; `book_id` optional exists books; `parts` max 255; `is_autograph` default false; `completeness_status` default complete; `scribe` max 255; `copy_date` max 255; `copy_hijri_year` 1..1500; `century` 1..21; `script_type` max 100; `material_type` max 100; `folios_count` min 0; `pages_count` default 0 min 0; `quires_count` min 0; `lines_per_page` min 1; `repository` max 255; `shelf_mark` max 100; `collection_name` max 255; `country` max 100; `city` max 100; `incipit`, `explicit`, `colophon`, `inscriptions` free optional text; `cover_path` max 1000; `file_path` max 1000; `description`, `notes`; `is_verified` default false; `author_ids`/`category_ids` max 50 exists. (Width/height, language/composite/base links, IIIF manifest, codicological JSON, metadata, verified/collated user IDs and counters are model columns not exposed by this handler input.)
- **Copy symbol validation (`copy_symbol`):** trimmed; whitespace/empty becomes `NULL`; exact-match uniqueness (no Arabic normalization) is scoped to non-empty `work_code`, includes soft-deleted rows, ignores the current row on update, and evaluates effective values after merging `Sometimes` fields; skipped when `work_code` is absent/blank or `copy_symbol` is `NULL`; collision error key `copy_symbol` with message `"رمز النسخة مستخدم مسبقًا داخل نفس المصنف."`; a database unique-index violation on the scoped copy-symbol index is mapped to the same `copy_symbol` validation error.
- **Store:** unique slug, create, sync authors/categories, redirect show with `"تم إنشاء المخطوطة بنجاح"`.
- **Show:** visibility/restricted check (403 `"هذه المخطوطة مقيّدة الوصول."`); exposes `copy_symbol`; loads authors, visible categories, visible `book`, visible `versions` with publisher/language/shelf ordered by `edition_number`; component `Manuscripts/Show`.
- **Edit/update:** same options; UpdateManuscript `Sometimes<T>` fields mirror NewManuscript (including `copy_symbol`); redirect show `"تم تحديث المخطوطة بنجاح"`.
- **Destroy:** soft delete, redirect index `"تم حذف المخطوطة بنجاح"`.
- **Viewer:** `manuscript_viewers::show` is documented in [Reader and media](reader-and-media.md#manuscript-viewer-manuscripter); `ViewerManuscript` includes `copy_symbol`.

### Audio and Video — `audios.rs`, `videos.rs`

- **Index:** `q` max 100; optional `status: MediaStatus`; search `title`, `subtitle`, `event_code`, `speaker`, `event_name`, `description`; order `title`, `id`; paginate 12; props asset list, `filters`, `statuses`.
- **Create props:** statuses, transcription statuses, authors, categories, books, series, `base_audios`; video create additionally `audios` and `base_videos`.
- **NewAudio fields:** `title` req max 500; `subtitle` max 500; `event_code` max 50; `copy_symbol` optional max 20; `status` default draft; `is_restricted` default false; `content_type` default `"lecture"` max 50; `speaker` max 255; `series_id` exists series; `base_audio_id` exists audios; `keep_priority` default 1 range 0..32767; `episode_number` min 0; `event_name` max 255; `recording_date` date; `recording_hijri_year` 1..1500; `recording_location` max 255; `recording_city` max 100; `recording_country` max 100; `duration_ms` default 0 min 0; `file_path`/`cover_path`/`stream_url` max 1000; `format` default `"mp3"` max 20; `bitrate`/`sample_rate` min 0; `channels` default `"mono"` max 20; `transcription_status` default `not_started`; `book_id` exists books; `abstract_text`, `description`; `is_featured` default false; `author_ids`/`category_ids` max 50 exists. `folder` and `file_last_modified_at` are import-only provenance columns, not form inputs.
- **NewVideo fields:** same core media fields (including `copy_symbol`) plus `season_number` min 0, `resolution` max 20, `width_pixels`/`height_pixels` min 0, `format` default `"mp4"`, `video_codec`/`audio_codec` max 50, `thumbnail_path` max 1000, `base_video_id` exists videos, `keep_priority` default 1 range 0..32767, `animated_preview_path` max 1000, `audio_id` exists audios, `book_id` exists books, series optional; does not expose scene/slide/segment counters, external ID, checksum, waveform, language, transcription completion fields or license fields in input. `folder` and `file_last_modified_at` are import-only provenance columns, not form inputs.
- **Copy symbol validation (`copy_symbol`, audio/video):** audio/video mirror the manuscript rules (trim; whitespace/empty becomes `NULL`; optional max 20; exact-match uniqueness with no Arabic normalization; includes soft-deleted rows; ignores current row on update and evaluates effective values after merging `Sometimes` fields; skipped when `event_code` is absent/blank or `copy_symbol` is `NULL`), scoped to non-empty `event_code` with collision error key `copy_symbol` and message `"رمز التسجيل مستخدم مسبقًا داخل نفس الحدث."`; a database unique-index violation on the scoped copy-symbol index is mapped to the same `copy_symbol` validation error.
- **Store:** unique slug, create, sync authors/categories; flash messages `"تم إنشاء الملف الصوتي بنجاح"` / `"تم إنشاء الفيديو بنجاح"`.
- **Show:** visibility; restricted check 403 `"هذا التسجيل الصوتي مقيّد الوصول."` / `"هذا التسجيل المرئي مقيّد الوصول."`; exposes `copy_symbol`; exposes `event_recordings` for the same non-empty `event_code` (visible, non-deleted, restricted rows excluded without clearance, ordered by `copy_symbol`, `id`; fields `id`, `slug`, `title`, `subtitle`, `copy_symbol`, `stream_url`, `file_path`, `cover_path`, `duration_ms`, `format`, `channels`, `sample_rate`; video `cover_path` falls back to `thumbnail_path`); loads authors, visible categories, visible book, visible series, visible `base_audio`/`base_video` (and visible audio for video); renders `Audios/Show` / `Videos/Show` with playback fields, `copy_symbol`, `event_recordings`, base relation, `keep_priority`, `animated_preview_path` (video), and read-only import metadata (`folder`, `file_last_modified_at`).
- **Edit/update:** mirror NewAudio/NewVideo as `Sometimes<T>` (including `copy_symbol`); update rejects self-referencing `base_audio_id`/`base_video_id` with `"لا يمكن أن يكون التسجيل الأصلي هو نفسه."`; edit props exclude the current record from `base_audios`/`base_videos`; redirect show with update flash messages.
- **Destroy:** soft delete; redirect index with `"تم حذف الملف الصوتي بنجاح"` / `"تم حذف الفيديو بنجاح"`.

### Authors — `authors.rs`

- **Index:** `q` max 100; search full_name, famous_name, bio; order full_name; paginate 12.
- **NewAuthor/UpdateAuthor:** `full_name` req max 500; `famous_name` req max 255; `kunya` max 100; `laqab` max 100; `nisba` max 255; `birth_hijri_year`/`death_hijri_year` 1..1500; `birth_gregorian_year`/`death_gregorian_year` -2000..2100; `century_hijri` 1..15 i16; `madhab` max 100; `original_region` max 255; `bio`; `viaf_id`/`wikidata_id` max 50; `is_verified` default false. (Avatar path, metadata, canonical URN, counters are not form inputs.)
- **Store:** slug from full_name; flash `"تم إضافة المؤلف بنجاح"`. **Show:** counts via `with_count` for books/manuscripts/audios/videos; component `Authors/Show`. **Destroy:** soft delete `"تم حذف المؤلف بنجاح"`.
- **Restore:** `author_restorations::store`, authorizes `soft_delete_records`, sets `deleted_at = None`, redirects index `"تمت استعادة المؤلف بنجاح"`.
- **Force delete:** `author_force_deletions::destroy`, handler requires `user.is_super_admin()` else 403 `"الحذف النهائي متاح للمدير العام فقط."`; hard-deletes row; redirect index `"تم حذف المؤلف نهائياً بنجاح"`.
- **Bulk destroy:** `author_bulk_deletions::store`; `{ ids: Vec<Uuid> }` required 1..100; authorizes `soft_delete_records`; soft-deletes matching visible rows; flash `"تم حذف المؤلفين المحددين بنجاح"`.

### Publishers — `publishers.rs`

- **Index:** `q` max 100 search name; order name; paginate 12.
- **Fields:** `name` req max 255; `country_code` max 3; `city` max 100; `website_url` max 500 + `url`; `establishment_year` 1..2100; `is_academic` default false; `logo_path` max 1000. (Slug generated; canonical URN/metadata not inputs.)
- **Store/update/destroy:** unique slug; show only renders publisher (no versions eager load); destroy soft deletes. New/Update accept `Sometimes` on update. Bulk destroy soft-deletes max 100.

### Bookers — `bookers.rs`

- **Index:** `q` max 100 search name/full_name/country; optional `booker_type: BookerType`; with counts for books/manuscripts/audios/videos; order name, id; paginate 12.
- **Fields:** `name` req max 255; `full_name` max 500; `canonical_urn` max 255 unique (ignores current route on update); `booker_type` default `person` on create and `Sometimes<BookerType>` on update (omitted leaves value unchanged); `death_hijri_year` 1..1500; `country` max 100; `bio`.
- **Show:** counts; **destroy:** soft delete; **bulk destroy:** soft delete max 100.

### Categories — `categories.rs`

- **Index:** `q` max 100 search name/description; eager loads parent; order `order_index`, `name`; paginate 20.
- **Fields:** `name` req max 255; `parent_id` optional exists categories; `description`; `icon` max 100; `color` max 50. `depth`, `order_index`, `path` are not form inputs; `path`/`depth` maintained by trigger.
- **Create/edit props:** `parents` = visible categories ordered by name excluding current id on edit.
- **Update cycle guard:** if `parent_id` present: rejects self (`"لا يمكن أن يكون التصنيف تابعاً لنفسه."`); `descends_from(candidate, category.id)` walks up to 100 ancestors and rejects moving under descendant (`"لا يمكن نقل التصنيف إلى أحد فروعه."`); exhausted/deep broken tree returns true (refuse).
- **Show:** counts and loads visible books/manuscripts/audios/videos + visible parent/children; children ordered order_index/name.
- **Destroy/bulk:** soft delete.

### Topics — `topics.rs`

- **Index:** `q` max 100 search name/description; eager parent; order name; paginate 12.
- **Fields:** `name` req max 255; `parent_id` exists topics; `description`.
- **Parent options:** visible topics ordered name excluding current on edit.
- **Update cycle guard:** same self/descendant checks with messages `"لا يمكن أن يكون الموضوع تابعاً لنفسه."` / `"لا يمكن نقل الموضوع إلى أحد فروعه."`.
- **Show:** counts/loads visible books; visible parent; visible children ordered name.
- **Destroy/bulk:** soft delete.

### Series — `series.rs`, `series/entities.rs`

- **Index:** `q` max 100 search title/description; eager author; order order_column, title; paginate 15.
- **Fields:** `title` req max 255; `description`; `author_id` exists authors; `parent_id` exists series; `kind` max 50; `order_column` default 0 min 0. (Slug generated as `Some(unique_slug(title))`.)
- **Create/edit props:** `authors`, `parents` = visible series ordered by title; edit excludes the current series and its descendants.
- **Update cycle guard:** if `parent_id` present: rejects self (`"لا يمكن أن تكون السلسلة تابعة لنفسها."`); `descends_from(candidate, series.id)` walks up to 100 ancestors and rejects moving under a descendant (`"لا يمكن نقل السلسلة إلى أحد فروعها."`); exhausted/deep broken tree returns true (refuse).
- **Show:** loads author, visible books/manuscripts/audios/videos, `entities => content_entity_options()`, plus visible `parent` and visible `children` (ordered order_column, title); component `Series/Show`.
- **Attach endpoint:** `POST /series/{series}/entities`; body `entity_type` required one of book/manuscript/audio/video, `entity_id` required UUID, `position` optional min 0. Checks series visible and entity visible; duplicate returns `success: true` without insert/ count change and message `"العنصر مضاف إلى السلسلة مسبقاً."`; otherwise attaches `Seriable { position: input.position }` (omitted position is stored as SQL `NULL`, meaning undecided), increments `items_count`, returns `{ success, entity_id, series_id, message: "تمت إضافة العنصر إلى السلسلة بنجاح" }`. No detach endpoint.
- **Update/destroy/bulk:** fields `Sometimes`; soft delete; bulk soft-deletes max 100.

### Collections — `collections.rs`, `collections/entities.rs`

- **Index:** `q` max 100 search name/description; eager user; order name; paginate 15.
- **Fields:** `name` req max 255; `description`; `is_public` default false. Store sets `user_id = Some(current_user.id)` and slug; create props empty.
- **Show:** loads owner and visible books/manuscripts/audios/videos plus `entities => content_entity_options()`.
- **Update:** `Sometimes` name/description/is_public; unlike most resources, update redirects to `collections::index` with `"تم تحديث المجموعة بنجاح"`.
- **Attach endpoint:** `POST /collections/{collection}/entities`; body `entity_type` one_of four, `entity_id`; duplicate idempotent message `"العنصر مضاف إلى المجموعة مسبقاً."`; attach with `Collectable { order_column: items_count + 1, added_at: now }`; increments `items_count`; response `{ success, entity_id, collection_id, message }`. No detach endpoint.
- **Destroy/bulk:** soft delete.

### Tags — `tags.rs`

- **Index:** `q` max 100 search name/tag_type; optional `tag_type` string max 100; with counts across content types; order name, id; paginate 30.
- **Fields:** `name` req max 255; `tag_type` default `"general"` max 100.
- **Show:** counts across content types; edit/update `Sometimes`; destroy authorizes `soft_delete_records` then **hard deletes** via `tag.delete()`; bulk destroy hard deletes max 100.

### Languages — `languages.rs`

- **Index:** `q` max 100 search name_arabic/name_native/code; optional `direction: LanguageDirection`; order name_arabic, id; paginate 20.
- **Create/edit props:** `directions` options (Arabic labels).
- **Fields:** `code` req max 10 unique languages.code; `name_arabic` req max 100 unique languages.name_arabic; `name_native` req max 100; `direction` default `rtl`; `is_active` default true. Update unique ignores current route `language`.
- **Show:** `LanguageUsage` counts: books where original_language_id or translation_language_id equals id; manuscripts/audios/videos where language_id equals id (counts query rows directly).
- **Destroy/bulk:** authorizes soft-delete policy but **hard deletes** rows.

### Shelves — `shelves.rs`

- **Index:** `q` max 100 search name/library_name/shelf_number; order name, id; paginate 20.
- **Fields:** `name` req max 255; `library_name` max 255; `hall_name` max 100; `cabinet_number` max 50; `shelf_number` max 50 unique (update ignores route `shelf`); `description`.
- **Show:** eager loads visible versions with publisher ordered created_at desc.
- **Destroy/bulk:** authorizes soft-delete policy but **hard deletes** rows.

### Comments — `comments.rs`

- **Index:** `q` max 100 search content; optional `status: CommentStatus`; eager user/entity; order created_at desc, id desc; paginate 10.
- **Create props:** statuses; `entity_options()` (books/manuscripts/audios/videos/content_nodes visible); `comment_options()` (visible comments newest first, label user name + 80-char excerpt).
- **NewComment:** `content` req; `entity_type` req max 50; `entity_id` UUID; `parent_id` optional exists comments; `anchor_id` max 100; validate `authenticated`; store parses `MorphType<InteractionEntity>`, checks visible target via `InteractionEntity::exists`, and parent must be visible and match same entity type/id; creates comment with authenticated user; redirect show `"تم إضافة التعليق بنجاح"`.
- **Show:** eager user/entity, visible parent, visible replies.
- **Edit/update:** policy `CommentPolicy::update` (author or super admin); `UpdateComment`: `content` req, `status` Sometimes, `is_internal` Sometimes; redirect show `"تم تحديث التعليق بنجاح"`.
- **Destroy:** policy `CommentPolicy::delete`; soft delete; redirect index `"تم حذف التعليق بنجاح"`.
- **Index/create/show**: any active authenticated user; `is_internal` is just a stored flag; admin moderation uses status/update.

### Notes — `notes.rs`

- **Index route handler requires authentication**: query visible notes; non-super-admin filter `is_private = false OR user_id = current`; `q` max 100 search content/highlight_text; optional `highlight_color`; eager user/entity; order created_at desc, id desc; paginate 10.
- **Create:** authorizes `save_research_notes` (authenticated non-guest); props colors + entity_options.
- **NewNote:** `content` req; `entity_type` req max 50; `entity_id`; `node_id` optional exists content_nodes; `anchor_id` max 100; `highlight_text`; `highlight_color` default yellow; `is_private` default true. Store validates MorphType parse and visible entity; creates with current user; redirect show `"تم إضافة الملاحظة بنجاح"`.
- **Show:** visible; `ensure_readable`: private note hidden (404 `"الملاحظة غير موجودة."`) unless owner or super admin; eager user/entity/visible node.
- **Edit/update:** policy `NotePolicy::update` (author/super admin); `UpdateNote`: `content` req, `highlight_text` Sometimes Option, `highlight_color` Sometimes, `is_private` Sometimes; redirect show `"تم تحديث الملاحظة بنجاح"`.
- **Destroy:** policy `NotePolicy::delete`; soft delete; redirect index `"تم حذف الملاحظة بنجاح"`.

### Activities and Deletions — `activities.rs`, `deletions.rs`

- Audit group (`super_admin,system_auditor`).
- `activities::index`: `q` max 100? parameter is `search` max 100 default empty; optional `activity_type` max 100; search description `contains` OR user name exists; order created_at desc, id desc; paginate 20; props `activities`, `filters`.
- `activities::show`: loads user; component `Activities/Show`.
- `deletions::index`: `search` max 100 default empty; search reason contains or user name contains; eager user; order deleted_at desc, id desc; paginate 20.
- `deletions::show`: loads user; component `Deletions/Show`.
- No create/update/destroy handlers for either model.

### Bulk destroy contract

All bulk endpoints share `BulkDestroy { ids: Vec<Uuid> }` required 1..100 IDs and `#[validate(authorize(UserPolicy::soft_delete_records))]`. Endpoints exist for categories, authors, publishers, topics, series, tags, languages, shelves, bookers. Soft delete: categories/authors/publishers/topics/series/bookers; hard delete: tags/languages/shelves. Redirects return to the resource index with a resource-specific Arabic success flash.

## Reader and studio JSON handlers

Detailed contracts, algorithms, and response shapes live in their guides:

- Reader show/search/position and manuscript viewer: [Reader and media](reader-and-media.md).
- Studio show/save/versions/nodes/segments/book-children/locks/uploads: [Studio](studio.md).
- Attach/version/reader errors and lock `423` payloads are shared through `studio/responses.rs` and `actions/studio/locks.rs`.

Quick endpoint index:

| Handler | Method/URI | Notes |
| --- | --- | --- |
| `reader::show` | `GET /reader/{entity_type}/{slug}/{child_id?}` | Public; optional user; `can_read` allows non-restricted or privileged; 404 when unknown/denied |
| `reader::book_show` | `GET /books/{book}/reader/{child_id?}` | Authenticated group; resolves book by slug; same reader render |
| `reader::search` | `GET /reader/{entity_type}/{slug}/search?q=` | Authenticated; `q` max 200; returns `{ results, count, query }`; empty query returns empty; substring match on node title/plain_text |
| `reader::save_position` | `POST /api/reader/position` | Authenticated; `entity_id`, `entity_type` max 50, `node_slug` max 255 optional, `scroll_offset` default 0, `timestamp` optional decimal; upserts per user/entity; returns `{ message: "تم حفظ موضع القراءة" }` |
| `studio::resume` | `GET /studio/resume` | Redirects to last studio URL or first visible book or `/dashboard` |
| `studio::editor::show` | `GET /studio/{type}/{slug}/{child_id?}` | Studio roles; renders `Studio/Show`; updates last studio fields |
| `studio::editor::save` / `save_full` | `POST /studio/{type}/{slug}/{child_id}/save` / `/studio/{type}/{slug}/save` | Node save requires lock token; full save requires document lock token and hash checks; `423`/`409`/`422` JSON rejection codes |
| `studio::nodes::store` | `POST /studio/{type}/{slug}/nodes` | `type`, `title` req max 500, `time` optional f64, `parent_id` optional UUID; returns `{ message, node, redirect }` |
| `studio::editor::versions/show_version/restore` | `/studio/{type}/{slug}/{child_id}/versions...` | JSON summaries/preview; restore requires node lock |
| `studio::book_contents::save/restore` | `/api/book-children/{id}/save` / `restore/{version?}` | Visible content node by UUID; save requires lock; restore latest when no version |
| `studio::segments::store/update/destroy` | `/api/segments` | Media only; timestamps in seconds; returns segment JSON; delete soft deletes |
| `studio::locks::*` | `/api/studio/locks*`, `/api/document-locks*` | Lease acquire/heartbeat/release; conflicts return `423` JSON |
| `studio::uploads::store` | `POST /studio/uploads` | Studio roles; file req extension-limited max 10240 KB; returns `StoredAttachment` |
| `system::run_command` | `POST /api/system/run-command` | `super_admin` + handler check; `command` req max 100; whitelist only; returns `CommandOutput { command, label, output }`; unknown `422`, failure `500` |
| `system::list_files` | `POST /api/system/list-files` | `super_admin` + handler check; `path` optional max 4096; sandboxed directory listing; 404/422/403 errors |

## Options helpers

`src/http/handlers/options.rs` exposes option builders used in form props:

| Helper | Output |
| --- | --- |
| `status_options(all, label)` | `[{ value, label }]` from enum values |
| `author_options()` | Visible authors (`is_visible`), ordered full_name, `{ id, label: full_name }` |
| `category_options()` | Visible categories ordered name |
| `book_options()` | Visible books ordered title |
| `series_options()` | Visible series ordered title |
| `audio_options()` | Visible audios ordered title |
| `video_options()` | Visible videos ordered title |
| `content_entity_options()` | Visible books, manuscripts, audios, videos concatenated; each `{ entity_type, entity_type_label, id, label }` |
| `entity_options()` | `content_entity_options()` plus visible content nodes; node label `title (node_type label)` |
