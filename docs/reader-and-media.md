# Reader and Media

[Back to documentation index](README.md)

## Reader routes

| Route | Auth | Handler | Behavior |
| --- | --- | --- | --- |
| `GET /reader/{entity_type}/{slug}/{child_id?}` | Public (optional user) | `reader::show` | Resolves entity type via `StudioEntityType::from_value` (unknown -> 404), visible entity by slug (404 if missing), renders full/focused content |
| `GET /books/{book}/reader/{child_id?}` | Auth + active | `reader::book_show` | Resolves visible Book by slug despite `{book}` parameter name; renders reader |
| `GET /reader/{entity_type}/{slug}/search` | Auth + active | `reader::search` | Searches entity content nodes; JSON response |
| `POST /api/reader/position` | Auth + active | `reader::save_position` | Upserts user's reading position |

`reader::render_reader` checks `actions::reader::can_read(entity, user)`: allowed when entity not restricted OR user has `role.can_view_restricted()` (`super_admin`, `system_auditor`, `chief_editor`, `editor`, `academic_reviewer`, `verified_researcher`). Otherwise aborts `404` `"المصدر غير موجود."`.

### `Reader/Show` props

`ReaderPageProps` serialized to Vue:

| Prop | Shape/meaning |
| --- | --- |
| `type` | `"book" \| "manuscript" \| "audio" \| "video"` (`entity_kind` serialized as `type`) |
| `entity` | `id`, `title`, `subtitle`, `copy_symbol`, `slug`, `entity_type`, `label` (Arabic type label), `is_media`, `is_restricted`, `stream_url`, `file_path`, `duration_ms` |
| `content` | active node `content_json` or null |
| `html_content` | active node `node.content()` (HTML else plain text) or `aggregate_content(nodes, type)` in full view |
| `is_full_view` | true when no valid `child_id` given |
| `active_child_id`, `active_slug` | selected node id/slug or null |
| `hierarchy` | ordered visible `ReaderNode[]`: `id`, `parent_id`, `title`, `slug`, `node_type`, `order`, `depth`, `is_leaf`, `start_ms`, `end_ms` |
| `reading_position` | current user's visible `ReadingPosition` row or null |
| `siblings_content` | for manuscripts: all pages mapped to `ReaderSibling {id, slug, title, content: content_json, html_content, metadata}`; empty otherwise |
| `event_recordings` | visible non-deleted recordings of the same `event_code` for audio/video (excluding restricted rows when the reader lacks clearance), ordered by `copy_symbol`, `id`; fields `id`, `slug`, `title`, `subtitle`, `copy_symbol`, `stream_url`, `file_path`, `cover_path`, `duration_ms`, `format`, `channels`, `sample_rate`; empty for books/manuscripts |
| `title` | `"{entity.title} | القارئ"` |

Node lookup: `child_id` matches UUID first, else slug via `find_node`; unknown child -> `404` `"المقطع المحدد غير موجود."`. Missing `child_id` opens full view. Media nodes are ordered by `(start_ms present?, start_ms, order)`; tree entities by `order, created_at` with aggregation parent-before-children ordered by `order`.

### Reader Vue behavior

- `Reader/Show.vue` initializes `useReaderStore().init(props)`, wires `readerTheme`, keyboard shortcuts, TOC/search panels, settings, media player, `MediaSync`, scroll progress, and reading position.
- For media, `MediaPlayer` is embedded; `MediaSync` shows timed segments (bounds resolved by `mediaSyncBounds.ts`: missing end uses next segment start, last open stays open), highlights active segment, auto-scrolls active/selected segment, click navigates to slug and seeks start.
- Reading position: for authenticated users scroll events are coalesced via `createRafCoalescer`; `scroll_offset` saved with 600 ms timer (`POST /api/reader/position` with current node slug, scroll offset). On mount saved `reading_position.scroll_offset` is applied only when authenticated and the saved `node_slug` or current `active_slug` is empty, or the two match. Guests do not persist positions.
- LocalStorage keys: `reader_font_size` (default 18), `reader_theme` (default `light`; themes `light`, `dark`, `sepia`), `reader_bookmarks` (parsed defensively by `parseStoredBookmarks`: only non-empty unique strings).
- Reader keyboard shortcuts (`getReaderShortcut`): `ArrowRight` previous, `ArrowLeft` next (RTL-aware; reversed if `rtl:false`), `F` fullscreen, `T` TOC, `/` search (authenticated only), `Ctrl/Cmd+,` settings; ignored for editable targets/modifiers.
- UI components: `ContentView`, `TableOfContents`, `SearchPanel` (500ms input debounce, request sequence guard, highlights snippets with escaped HTML/regex), `ReadingControls`, `ProgressBar`, `MediaSync`.

## In-entity search

`GET /reader/{entity_type}/{slug}/search?q=...` (auth + active):

1. Parses entity type; resolves visible entity by slug (404 missing); `can_read` denied -> 404.
2. Query `ReaderSearchFilters { q: String default "" max_length(200) }`, trimmed.
3. Empty query returns `{ "results": [], "count": 0, "query": "" }`.
4. Lowercases query; iterates `nodes_for(entity)` visible nodes; match if `node.title.to_lowercase().contains(needle)` or `node.plain_text.to_lowercase().contains(needle)`.
5. Result fields: `{ id, slug, title, snippet, timestamp: start_ms/1000 or null, page: page_number or null }`.
6. `snippet_for(text, needle)`: if text empty -> `""`; if no substring match (e.g., title-only match) -> first 100 chars + `"..."`; else takes 40 chars before match and up to 80 chars after match, adding leading/trailing `"..."` when clipped. Unicode-safe via char indices from lowercase byte position.
7. Response `{ "results": results, "count": results.len(), "query": query }`. No pagination/database full-text; suitable for per-entity node lists.

Global catalog search (`GET /search?q=`) is separate and title/name-based; see [Library and catalog](library-and-catalog.md#global-search).

## Reading positions

`POST /api/reader/position` input `SavePositionInput` (validated authenticated):

| Field | Type/constraint |
| --- | --- |
| `entity_id` | UUID |
| `entity_type` | string max 50, parsed via `parse_entity_type` (invalid -> 404) |
| `node_slug` | optional string max 255; trimmed and must match a visible node of the entity |
| `scroll_offset` | i32 default 0; `>= 0` |
| `timestamp` | optional `Decimal` |

Handler resolves visible entity by ID (`resolve_entity_by_id`), 404 if missing; enforces `can_read` (404 if denied); validates that a non-empty `node_slug` belongs to the entity's visible nodes (422 `node_slug` otherwise) and that `scroll_offset` is non-negative; then calls `actions::reader::save_position(user.id, entity_type.value(), entity_id, node_slug.unwrap_or_default(), scroll_offset, timestamp)`. The action performs an atomic `ReadingPosition::upsert` keyed on `(user_id, entity_type, entity_id)` updating `node_slug`, `scroll_offset`, `timestamp`, `last_read_at=now`, and clearing `deleted_at`, then returns the saved row. Returns `{ "message": "تم حفظ موضع القراءة" }`.

## Manuscript viewer (Manuscripter)

`GET /manuscripts/{manuscript}/viewer/{child_id?}` (`manuscript_viewers::show`, auth + active):

1. `ensure_visible(&manuscript)` (404 if soft-deleted).
2. If `manuscript.is_restricted && !user.can_view_restricted()` -> `403` `"هذه المخطوطة مقيّدة الوصول."`.
3. Loads nodes; `child_id` resolves via `find_node` (UUID or slug); unknown -> `404` `"صفحة المخطوطة غير موجودة."`; valid -> `active_child_id`.
4. Builds `ViewerManuscript`:
   - manuscript: `id`, `title`, `original_title`, `slug`, `work_code`, `copy_symbol`, `catalog_number`, `cover_path`, `file_path`.
   - `children` pages: `id`, `slug`, `title`, `order`, `page_number`, `folio_number`, `image_url`.
   - `image_url` preference: `node.metadata["image_url"]` -> `streamed_image`, else `manuscript.cover_path`, else `manuscript.file_path`. `streamed_image` trims, returns unchanged if starts with `http://`, `https://`, `/`, `blob:`, `data:`, else prefixes `/stream/image/`.
5. `siblings_for(manuscript, can_view_restricted)`: if manuscript has no `work_code` -> empty; else other visible manuscripts with same `work_code` ordered `title, id`; filters `is_restricted=false` when user lacks clearance; loads nodes for each and builds `ViewerManuscript` entries (including `copy_symbol` and `original_title`; grouping/order unchanged).
6. Props `manuscript`, `siblings`, `active_child_id`; component `Manuscripts/Viewer.vue` renders full-screen `ManuscriptClient`.
7. Entry points: the `/manuscripts` index row action `العارض` and the `/manuscripts/{id}` show-page action `العارض` both link to `/manuscripts/{id}/viewer` (the public `/reader/manuscript/{slug}` route is a separate text reader and does not list sibling copies).

### Manuscripter UI/store (`resources/js/components/manuscripter/`, `composables/manuscriptStore.ts`, `useManuscript.ts`)

- `ManuscriptClient` initializes store with `setResource(manuscript, siblings, activeChildId)`; watches entity id to reset state; watches `activeChildId` to update `shotNumber` from page id/slug; watches `shotNumber` to emit `navigate(pageId)` for route change (skipping initial default shot 1 without activeChildId); updates window width listener; on unmount cleans up listeners/timer.
- View modes: `default` -> `DefaultView` (thumbnail list with double-click set shot/list), `grid` -> `GridView`, `list` -> `SingleView` or `CompareView` when compare mode. In compare mode each selected copy keeps its own shot number (`versionShots`) and is edited independently from its header chip input or its panel filmstrip/previous-next controls; the shared single-shot input and footer filmstrip are hidden. Each `CompareView` panel has its own page buttons, pinned previous/next buttons outside the scrollable page strip, shot counter, filename overlay, and resize handle.
- Store state: `manuscript`, `siblings`, `shotNumber=1`, `versionShots`, `activeSlug`, `viewMode='list'`, `isCompareMode=false`, `selectedVersionIds=[main.id]`, `panelWidths`, `zoomLevel=1`, `isPanning`, `windowWidth=1024`; footer zoom controls call `zoomIn`/`zoomOut`/`resetZoom` (10% steps, clamped 0.5–3.0) and SingleView applies the zoom to page width.
- Getters/actions: `allVersions` merges main + siblings with labels (`catalog_number || work_code || title || 'الأصل'` / `'نسخة أخرى'`), appending the copy title (and a counter if still duplicated) when several versions share the same label; `ManuscriptVersionData` also exposes optional `copy_symbol?: string | null` and `original_title?: string | null`; version labels prefer trimmed `copy_symbol`, then `original_title`, then the existing catalog/work/title fallbacks without changing order; `displayedVersions` filtered by selection, `totalPages` max pages among displayed, `getPageUrl` preference page `image_url` -> `metadata.image_url` -> `manuscript.file_path` -> `cover_path` -> `/stream/image/`; `getVersionShot`; `reset` clears resource/navigation/view/zoom (keeps windowWidth); `setResource` resets and maps initial child id/slug to shot; `setShot` updates global shot and clears per-version shots; `maxPagesForVersion`/`clampShotForVersion`/`ensureVersionShot` manage per-copy shot bounds; `setVersionShot` validates 1..pages; `toggleVersionSelection` single mode switches to one version, compare mode toggles but never deselects last and initializes a new copy's shot; `setCompareMode(true)` selects first two versions if <=1 selected, initializes per-copy shots clamped from the global shot, and switches view to `list`; `setCompareMode(false)` keeps the first selected version, restores its stored shot (clamped) to the global shot, and clears `versionShots`; `distributeWidths` splits 100% across displayed.
- `ManuscriptHeader` shows the manuscript's `original_title` when present (falling back to `title`) without displaying the slug or work code; version chips label copies with `copy_symbol` then `original_title` before the existing fallbacks. `ManuscriptClient` emits route navigation only when the main manuscript is among `displayedVersions`, so browsing a sibling copy remains local to the viewer instead of moving the studio editor or route to a main-manuscript page.
- `useManuscript.ts`: `parseFilename` strips path/extension or `N/A`; `calculateResize(movementX, containerWidth, currentWidth, nextWidth)` uses RTL sign (`deltaPercent = (-movementX/containerWidth)*100`), returns null if either panel would drop below 10%.
- Page navigation: `Viewer.vue` calls `router.get('/manuscripts/{id}/viewer/{pageId}', {}, { preserveState: true, preserveScroll: true })`.
- Header/footer: view mode toggles, version selector, shot/slider controls, compare selects, functional zoom controls.

## Media streaming

Public routes in `src/http/handlers/media.rs`:

| Route | Fallback prefix | Default MIME when target has no extension |
| --- | --- | --- |
| `GET /stream/audio/{*path}` | `imports/` | `audio/mpeg` |
| `GET /stream/video/{*path}` | `videos/` | `video/mp4` |
| `GET /stream/image/{*path}` | `images/` | `image/jpeg` |

`stream(request, root, path, fallback_prefix, default_mime)`:

1. `relative = path.replace('\\', "/")`; `is_safe_relative` rejects empty, leading `/`, NUL byte, or any `..` segment -> `404`. Extensions are restricted to the route allowlist (`mp3/wav/...` audio, `mp4/mov/...` video, `jpg/png/webp/gif/pdf/...` image); HTML/SVG and other active types -> 404.
2. If the path belongs to a restricted entity (books/manuscripts/audios/videos fields or manuscript node `metadata.image_url`), require an active reader with `can_view_restricted`; otherwise 404.
3. `media_root(root)`: if `MEDIA_ROOT` absolute use as-is, else `config.app.base_path.join(root)`; canonicalize root, failure -> 404.
4. Candidate `root.join(relative)`; if not a regular file and `relative` doesn't start with `fallback_prefix`, retry `root.join(fallback_prefix + relative)`.
5. Canonicalize candidate; require final path `starts_with(canonical root)` and metadata is file; otherwise 404 (blocks symlink escape).
6. Return `File::new(path).with_header("cache-control","private, max-age=3600")`; if file has extension preserve detected MIME, else apply route default `content_type`.
7. Framework `File` supports range requests (`Accept-Ranges: bytes`, 206 partial content) for audio/video seeking.

Tests `tests/media.rs` cover range support, fallback dirs (`videos/` etc.), root stream, missing -> 404, `..`/percent-encoded traversal rejection, unix symlink escape rejection, active content type rejection, restricted media clearance, default content-type for extensionless file, cache header.

## Media entities and player

Audio/video records expose playback fields (`duration_ms`, `file_path`, `stream_url`, `cover_path`, `thumbnail_path`, `format`, `bitrate`, `sample_rate`, `channels`) and statuses (`MediaStatus`, `TranscriptionStatus`). Segments are content nodes with `start_ms`/`end_ms` created/updated via `/api/segments` (studio doc). Upload endpoints & rules: [Library and catalog](library-and-catalog.md#uploads-and-files).

### Source resolution (`composables/playerSource.ts`)

Priority in `buildPlayerSource({media,type,activeChildId,segments})`:

1. If `activeChildId` matches a segment's `id`/`slug` and segment has `file_path` -> `/stream/{audio|video}/{encoded path}`.
2. Else `media.stream_url` as-is.
3. Else `media.versions?.[0]?.file_path || media.file_path` -> `/stream/{audio|video}/{encoded path}`.
4. Else `{ src: null, unavailable: true }` (no sample/demo fallback).

Path encoding encodes each segment preserving slashes. `mediaImageUrl` returns http(s) unchanged, rejects `//` protocol-relative, returns single-leading-slash unchanged, normalizes `\` to `/`, rejects `..`, otherwise `/stream/image/{encoded}`.

### Player store and element binding

- `mediaStore.ts` singleton (`useMediaStore()`): floating window state (`isOpen=true`, `isCollapsed`, `isDocked`, `isIntegrated`, `isMaximized`, `isPlaylistOpen`, `sizeMode='standard'` values `mini|standard|theater|full`), `windowPos {left:343,top:150}`, `dimensions {width:500,height:480}` (audio height 240 on load), `currentMedia`, `segments`, `activeSegmentSlug`, `type='video'`, `currentTime`, `mediaDuration`, `seekRequest`, `isFloating` computed; actions clamp position to viewport, enforce 300x150 min dimensions, reset layout, cycle size, add/remove/update segments sorted by start, set active, request seek with timestamp, format/parse time.
- `MediaPlayer.vue`: floating window mode uses shared store; `embedded` mode uses local collapsed/playlist/active state; accepts `eventRecordings`, `recordingId` and `autoplay`, normalizes recordings with `composables/playerRecordings.ts` (`toPlayerRecordings`), and passes `subtitle`, `copySymbol`, `recordings`, `activeRecordingId` to `PlayerHeader`; clicking another copy-symbol chip emits `select-recording` and the page navigates to that recording's URL (`/studio/{type}/{slug}`, `/reader/{type}/{slug}`, `/audios/{id}`, `/videos/{id}`) after scheduling autoplay via `composables/mediaAutoplay.ts`; the target page consumes the scheduled id and passes `autoplay` to `MediaPlayer`, which calls `play()` on mount when a source exists; clicking the active chip plays the current recording; emits timeupdate/ready/ended/segment-change/close/toggle-dock/toggle-playlist/add-segment/delete-segment/update-segment/navigate-full/select-recording; integrates `VideoScreen` media element ref with `useMedia`; watches external seek requests; tracks active segment from currentTime while playing unless user navigates; supports segment management events.
- `useMedia(mediaRef, events)`: unwraps ref/nested ref/element; binds play/pause/waiting/playing/timeupdate/loadedmetadata/ended/progress events on element change and cleans up on unmount; throttles timeupdate state/events to 250ms (`TIME_UPDATE_INTERVAL_MS`), enforces loop range every timeupdate before throttle; seek clamps `[0, duration || el.duration || Infinity]` with generation/fallback timers; volume preserves `lastAudibleVolume`, mute toggle; playback rate; loop point cycle start->end->clear; `formatMediaTime` mm:ss/hh:mm:ss; `parseMediaTime` validates HH:MM:SS, MM:SS, raw seconds bounds.
- Keyboard shortcuts (`playerShortcuts.ts`): Space play/pause, ArrowRight seek forward, ArrowLeft backward, M mute, F fullscreen, ArrowUp/Down volume; blocked if player closed/collapsed, event defaultPrevented, editable or interactive target, or modifier.
- `components/player/`: `MediaPlayer`, `PlayerControls`, `PlayerHeader` (subtitle falling back to title, plus clickable event `copy_symbol` chips or a single fallback badge), `PlayerIcon`, `PlayerMenu`, `PlayerPlaylist`, `ResizeHandles`, `VideoScreen`.

## Reader/media tests

`tests/reader.rs` covers public book reader, unknown entities/nodes 404, restricted access, slug book reader, manuscript pages payload, in-entity search, position save/move/restore, unknown entity/node and negative-offset position rejection, media playback fields/timed segments. `tests/media.rs` covers streaming/range/security. Frontend tests under `components/reader/__tests__`, `components/player/__tests__`, `components/manuscripter/__tests__`, `pages/Reader/__tests__`, and related composables cover store/theme/search/shortcuts/player/manuscript UI behavior.


## Reader hierarchy

`actions/reader.rs::hierarchy` traverses the entity's nodes in depth-first reading order: roots sorted by `order`, then each node's children recursively; orphan/cyclic nodes are appended once in their stored order.
