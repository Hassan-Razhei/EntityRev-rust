# Frontend Reference

[Back to documentation index](README.md)

This reference maps the Vue/Inertia frontend under `resources/js/` to its modules, stores, prop contracts, and behaviors. For overview and architecture rules see [Frontend](frontend.md).

## Bootstrap and shell

- `resources/js/app.ts`: `createInertiaApp` with `serverHead: true`, progress `#F53003`; registers a global Inertia `before` hook that propagates a validated cockpit `return_to` query parameter to entity workspace links and sends `X-Cockpit-Return-To` on mutations (with `replace: true`); in dev registers `laravel:restarted` -> `router.reload()` on `document`.
- `resources/views/app.html`: RTL Arabic document (`lang="ar" dir="rtl"`), Cairo font from bunny.net, inline theme script reading `localStorage.theme` and `prefers-color-scheme` to toggle `dark` on `<html>`, `vite("resources/js/app.ts", "resources/js/pages/" ~ page.component ~ ".vue")`, `{{ inertia_head }}`, `{{ inertia }}`.
- `resources/css/app.css`: Tailwind v4 entry.
- `src/http/middleware/handle_inertia_requests.rs`: shares `name`, `status`, sanitized `auth.user`; `configure` sets `encrypt_history(true)`; `error_page` returns `"Error"`.
- `layouts/AppLayout.vue`: sidebar + navbar + main card; reads `usePage().props.status`; persists `isSidebarOpen` in localStorage (`'false'` means collapsed); mobile drawer state local.
- `layouts/navigation.ts`: `buildNavigation(auth)` returns groups in order: main (`/dashboard`, `/search`), library (books, manuscripts, audios, videos), people (authors, publishers, bookers), organization (categories, topics, series, collections, tags, languages, shelves), community (comments, notes), studio (only `auth.user.can.access_studio`, link `/studio/resume`), system (cockpit only role `super_admin`; activities/deletions only `can.view_audit_logs`).
- `ThemeToggle.vue` persists `theme` and toggles `dark` class; `GlobalSearch.vue` navigates to `/search?q=...` (trimmed; ignores empty); `UserMenu.vue` user/logout actions.

## Page prop contracts

| Page component | Props sent by Rust handler |
| --- | --- |
| `Auth/Login` | `login_url`, `status` |
| `Auth/Register` | `register_url`, `login_url` |
| `Dashboard` | none beyond shared `auth`/`status` |
| `Search/Index` | `term`, `results: { books, manuscripts, audios, videos, authors, series }` where items are `{ id, title }` |
| `Books/Index` | `books` paginator, `filters { q }` |
| `Books/Create` / `Books/Edit` | `statuses`, `authors`, `categories`; Edit also `book` |
| `Books/Show` | `book` with authors and visible categories |
| `Manuscripts/Index` | paginator, `filters { q, status }`, `validation_error` (nullable string), `statuses`; `xl+` table (`min-w-[44rem]`) plus `<xl` cards; `role="search"` form with labelled `q`/`status` fields; the search input uses `maxlength="100"` and overlong terms are also blocked locally with an alert, while server `validation_error` is shown in `role="alert"` and wired via `aria-invalid`/`aria-describedby`; the search button, status select and reset button disable with `aria-busy` while a request is in flight and duplicate submits are ignored; desktop/mobile empty states |
| `Manuscripts/Create` / `Edit` | `statuses`, `completeness_statuses`, `authors`, `categories`, `books` (+ `manuscript` with `copy_symbol`); form includes `copy_symbol` (`رمز النسخة`, maxlength 20, `dir="auto"`) with hint when `work_code` is blank |
| `Manuscripts/Show` | `manuscript` with authors, categories, book, versions; displays `copy_symbol` (`—` when null) in the وصف النسخة card |
| `Manuscripts/Viewer` | `manuscript`, `siblings`, `active_child_id` (each `ViewerManuscript` includes `copy_symbol` and `original_title`) |
| `Audios/*`, `Videos/*` | list filters/statuses; forms statuses, transcription statuses, authors, categories, books, series, `base_audios` (audio) / `audios` + `base_videos` (video), keep priority and animated preview path (video); forms include `copy_symbol` (`رمز التسجيل`, maxlength 20, `dir="auto"`) with hint when `event_code` is blank; Show displays `copy_symbol` (`—` when null) in the التسجيل والسياق card, entity with relations + read-only provenance metadata; Index paginator |
| `Authors/Index/Show/Create/Edit` | paginator/filters or `author` (+ counts on show) |
| `Publishers/*`, `Bookers/*`, `Categories/*`, `Topics/*`, `Series/*`, `Collections/*`, `Tags/*`, `Languages/*`, `Shelves/*` | Standard CRUD page props; forms include option lists (`parents`, `authors`, `directions`, etc.; series parents exclude self/descendants on edit) and Show includes loaded relations/counts where the handler loads them (Series Show gets `parent`/`children` plus `series.kind`) |
| `Comments/*` | Index paginator+filters; Create `statuses`, `entities`, `comments`; Show comment with relations; Edit `comment`,`statuses` |
| `Notes/*` | Index paginator+filters; Create `colors`,`entities`; Show note with relations; Edit `note`,`colors` |
| `Activities/*`, `Deletions/*` | Index paginator+filters; Show entity with user |
| `Studio/Show` | `StudioPageProps`: `entity`, `nodes`, `content_node`, `editor_content`, `full_content`, `is_full_view`, `active_child_id`, `content_versions`, `content_versions_count`, `node_types`, `visual_map`, `manuscript`, `siblings`, `event_recordings`, `title` |
| `Reader/Show` | `ReaderPageProps`: `type`, `entity`, `content`, `html_content`, `is_full_view`, `active_child_id`, `active_slug`, `hierarchy`, `reading_position`, `siblings_content`, `event_recordings`, `title` |
| `AdminDashboard/Index` | `Cockpit` props from `cockpit.rs` (stats, status metadata, asset pages, recent lists, deletions, categories, tags, versions, collections, series, topics) |
| `Error` | `error` prop `{ status, message }` plus shared props (`auth`/`status`); component handles missing optional shared props |

## Shared composables and helpers

| Module | Exports / contract |
| --- | --- |
| `composables/store.ts` | `createStore(definition)` unwraps refs into plain getter/setter properties (computed/readonly refs remain getter-only); returns `StoreState<T>` |
| `composables/useHttp.ts` | `csrfToken()` reads decoded `XSRF-TOKEN` cookie; `request<T>(url, method, body?)` fetch JSON with `Accept`, `Content-Type`, `X-XSRF-TOKEN` and throws parsed error payload; `failureMessage(reason)` flattens `errors` and message |
| `composables/studioApi.ts` | `xsrfToken()`; `StudioApiError(status, payload)`; `requestJson<T>(url, { method, body, keepalive, signal })` sends `Accept`, `X-Requested-With`, JSON content-type when body present, `X-XSRF-TOKEN`, `credentials: same-origin`; `failureMessage(error)` |
| `composables/systemApi.ts` | Re-exports `csrfToken`, `failureMessage`, `request`; exports `CommandOutput` type |
| `composables/confirmDialog.ts` | `confirmAction(options)` creates an accessible modal dialog with inline styles and resolves `Promise<boolean>`; returns `false` without DOM; supports Escape/overlay cancel, focus management, cleanup; `role="dialog"`/`aria-modal` with `aria-labelledby` and `aria-describedby` for the message; reads the root `dark` class to choose light/dark surface and text colors; cancel/confirm buttons use `min-height: 44px` |
| `composables/keyboard.ts` | `isEditableTarget`, `isInteractiveTarget`, `hasModifier`, `getFocusableElements`, `inertBackgroundOf`, `trapFocus` helpers |
| `composables/rafCoalesce.ts` | `createRafCoalescer(fn)` coalesces calls per animation frame; returns `{ schedule, cancel }` (see tests) |
| `composables/resourceIndex.ts` | `Paginator<T>`, `PaginatorLink`, `IndexColumn`, `paginatorLabel(raw)` strips HTML/entities and normalizes prev/next labels to Arabic |
| `composables/resourceUpload.ts` | Upload rule constants (`IMAGE_UPLOAD_RULES` 2048 KB, `PDF_UPLOAD_RULES` 51200 KB, `AUDIO_UPLOAD_RULES` 51200 KB, `VIDEO_UPLOAD_RULES` 102400 KB), `validateResourceFile`, `uploadResourceFile` with XHR progress, abort support, CSRF header, `UploadedResource` |
| `composables/useTableQuery.ts` | `useTableQuery()` builds/navigates Inertia URLs preserving path/hash/other params and resetting `page=1` when filters change; `useDebouncedCallback(fn, delay=300)` |
| `composables/useBulkSelection.ts` | Selection from `rows`, all-selected computed, `bulkDestroy(message)` posts `{ ids }` after confirm; `canBulkDelete` from `auth.user.can.soft_delete` |
| `composables/useRowSelection.ts` | Generic row selection helper used by tables |
| `composables/tableContracts.ts` | Column/card/sort/client-filter/attach/bulk/asset-table config types, `dbColumns(specs)`, `statusMetaKey` injection key, `internalHref` |

## Studio and editor frontend

### Stores and orchestration

- `composables/studioContracts.ts`: mirrors Rust JSON contracts: `CONTENT_NODE_TYPES`, `StudioEntityType`, `StudioEntity`, `NodeSummary`, `ContentNode`, `VersionSummary`, `NodeTypeOption`, `VisualMap`, lock payload/conflict shapes; `STUDIO_LOCK_TTL_SECONDS = 45`, `STUDIO_LOCK_HEARTBEAT_SECONDS = 30`; `allowedVisualMap` filters backend map to persisted node kinds.
- `composables/studioApi.ts`, `studioLock.ts`, `documentLock.ts`: node and document locks use module-level refs (one shared lease/timer), `resolveStudioLockNodeId` rejects `full`/non-UUIDs, statuses `idle | acquiring | locked | conflict | error`, acquire/heartbeat/release with 1500 ms release timeout (`STUDIO_LOCK_RELEASE_TIMEOUT_MS`), late-token best-effort release after races, keepalive option, conflict payload normalization.
- `composables/editorStore.ts`: single module-level store via `useEditorStore()`; state includes `currentEntity`, `currentContentNode`, `content`, `editorMode`, `isSaving`, `lastSaved`, `lastRevision`, `lastRevisions`, `lastSaveMessage`, `lastSaveIsError`, `documentLockToken`, `resourceData`, `hierarchy`, `navigation`, `contentVersion`, `savedContentSnapshot`, `fullContent`, `baseContentHashes`, `saveGeneration`, `inFlightSave`, `editor`, `revision`; getters `documentTitle`, `hasUnsavedChanges`, `canUndo`, `canRedo`; actions `setDocumentLockToken`, `loadDocument`, `setBaseContentHashes`, `updateContent`, `togglePin`, `setEditorMode`, `setResourceData`, `setTitle`, `setEditor`, `executeCommand`, `isActive`, `snapshotEditor`, `save`.
  - `save` builds save payloads (`StudioSavePayload`) for node vs full view, includes lock tokens/hashes/footnotes/segments, handles `StudioApiError`/`423`/`409` responses, serializes in-flight saves and tracks save generation.
- `composables/useEditorSave.ts`: 30-second interval (`30_000` ms) autosave for dirty, non-ephemeral nodes with `currentContentNode` + `currentEntity`; skips ephemeral/non-lockable nodes and concurrent saves; flushes on scope dispose; returns `{ save, flush, startAutoSave, stopAutoSave }`.
- `composables/studioNavigation.ts`: `STUDIO_VISIT_OPTIONS = { preserveState: true, preserveScroll: true }`; `studioVisitUrl(type, slug, childId?)`.
- `composables/studioMediaDeletion.ts`: `STUDIO_MEDIA_DELETED_PROPS` list and `reloadAfterMediaDeletion(router)` reloads only studio props (`entity`, `nodes`, `content_node`, `editor_content`, `full_content`, `is_full_view`, `active_child_id`, versions) while staying on current route.
- `composables/useStudioContentProcess.ts`: `insertNode(type, title, time?, parentId?)` validates allowed visual map/kind, resolves parent (non-media lockable active node), optimistically adds an ephemeral media segment when time given, POSTs `/studio/{type}/{slug}/nodes`, reloads `STUDIO_NODE_INSERTED_PROPS`, clears/records save message.
- `composables/useVersionSummaries.ts`: loads `/studio/{type}/{slug}/{nodeId}/versions`, guards stale requests by request id, resets on entity/node change, exposes `{ versions, count, isLoading, error, load }`.
- `composables/useVersionHistory.ts`: preview/restore one revision; requires active matching node lock (`hasMatchingLock`); `versionUrl` builds `/studio/{type}/{slug}/{nodeId}/versions/{n}`; guards stale preview/restore requests and exposes errors.

### Studio pages

- `pages/Studio/Show.vue`: thin component forwarding props to `StudioLayout`.
- `StudioLayout.vue`: owns full-screen workspace; header shows media `entity.subtitle` when present, otherwise `entity.original_title` when present (falling back to `entity.title`); initializes editor/media/manuscript stores; lock lifecycles (`useStudioLock`, `useDocumentLock`), `useEditorSave({autoStart: true})`, navigation, insert flow, save mode (`autosave`/`milestone`), change summary, version history panel, media deletion reload, `documentLockToken` into editor store.
- `EditorPane.vue`: Tiptap `EditorSurface` + toolbar + media player for media entities + footnote editor + segment controls.
- `ReferencePane.vue`: manuscript reference (`ManuscriptClient`) or reference/helper panel.
- `FullViewSegments.vue`: derives segment list from `splitFullViewSegments(store.editor?.state.doc)` (reactive via `store.revision`), shows count/snippet and jumps to child.
- `SplitPane.vue`, `StudioAddButton.vue`, `StudioLockStatus.vue`, `DocumentLockStatus.vue`, `VersionHistoryPanel.vue`: layout/controls/status/panel components.

### Editor surface and extensions

`EditorSurface.vue` configures Tiptap with:

- `StarterKit` (heading/paragraph disabled in favor of custom ones), `CustomHeading`/`CustomParagraph` (`structureExtensions.ts`) preserving marker attributes: `class`, `data-id`, `data-type`, `data-segment-link`, `data-start-time`, `data-content-hash`; intentionally skips `data-folio`/`data-page`.
- `TextAlign` for heading/paragraph with alignments `left|center|right|justify`, default right; `Placeholder` with Arabic placeholder.
- `SegmentLink` mark (`span[data-segment-link]` with `data-id`, `data-start-time`, title; click seeks player via `mediaStore.requestSeek` and emits `navigate`).
- `ScientificFootnote` mark and footnote utilities (`FootnoteExtension.ts`, `footnoteStore.ts`, `footnoteJson.ts`, `footnoteBodies.ts`, `footnoteTypes.ts`, `FootnoteEditor.vue`, `FootnoteModal.vue`); types normalized; bodies extracted/stripped/injected around JSON save.
- Heritage nodes: `HeritagePoetry` (`div[data-type="heritage-poetry"]`, attrs `sadr`, `ajuz`, `poet`, `source`), `QuranicVerse` (`div[data-type="quranic-verse"]`, attrs `text`, `surah`, `ayah`), node views and modals; supported by `EditorCommandName` `insertHeritagePoetry`/`insertQuranicVerse` and panel state (`editorPanels.ts` panels `poetry | quran | export`).
- `FileNode` (`file-attachment` atom block, attrs `src`, `filename`, `mime`), drag/drop upload (`DragAndDropExtension`, `DragHandleExtension`, `uploadFile` using `/studio/uploads`), slash command menu (`CommandExtension`, `CommandList`, `commandMenu`, `SuggestionUtils`) and bubble/floating menus.
- Toolbar groups under `toolbar/groups/` (`BlockGroup`, `DocumentGroup` export, `FormattingGroup`, `HeritageGroup`, `HistoryGroup`, `InsertGroup`, `ListGroup`, `ScientificGroup`, `StructureGroup`, `TextAlignGroup`) share `toolbarItems.ts` (`TOOLBAR_COMMANDS`, heading labels/levels 1–6, alignments) and `editorCommands.ts` (`runEditorCommand` supports bold, italic, strike, heading, setParagraph, lists, code/codeBlock, blockquote, horizontalRule, undo/redo, textAlign/align*, unsetAllMarks, clearNodes, heritage poetry/Quranic verse).
- Export (`export/exportContent.ts`, `exportFormats.ts`, `ExportModal.vue`): formats HTML, JSON, plain text with MIME/extension metadata; builds from `EditorSnapshot`.
- Full-view splitting (`fullView/splitFullView.ts`): splits ProseMirror doc at heading markers (`structure-marker`, `data-id`, `data-segment-link`) or paragraph markers (`structure-marker-text` + `data-id`) and legacy `segmentLink` marks; trims trailing `:` from titles.

## Player frontend

- `composables/mediaStore.ts`: module-level singleton `useMediaStore()` with `createStore`; state: docked/integrated/maximized/playlist/open/collapsed/dragging/resizing/sizeMode (`mini|standard|theater|full`), window position/dimensions, current media/segments/activeSegmentSlug/type/seekRequest/currentTime/mediaDuration; getter `isFloating`; actions: dock/playlist/position/dimensions/integrated/loadMedia/drag/resize/active segment/maximize/open/formatTime/cycleSize/collapse/resetLayout/requestSeek/add/remove/updateSegment/time setters/parseTime. Window position clamps to viewport; dimensions minimum 300x150; segments sorted by start time.
- `composables/useMedia.ts`: binds HTML5 media element events (`play`, `pause`, `waiting`, `playing`, `timeupdate`, `loadedmetadata`, `ended`, `progress`, etc.); throttles state/events to `TIME_UPDATE_INTERVAL_MS = 250`; enforces loop range even when throttled; seeks clamp 0..duration with generation/fallback handling; exposes `formatMediaTime` (mm:ss or hh:mm:ss), `parseMediaTime`, volume/mute/playback rate/loop methods.
- `composables/mediaAutoplay.ts`: `MEDIA_AUTOPLAY_STORAGE_KEY`, `scheduleMediaAutoplay(id)` / `consumeMediaAutoplay(id)` session-storage handoff used by copy-symbol navigation so the target page autoplays the selected recording.
- `composables/playerSource.ts`: `buildPlayerSource` priority (active segment `file_path` -> `stream_url` -> `versions[0].file_path`/`file_path` -> unavailable); `mediaStreamUrl` encodes path segments; `mediaImageUrl` allows http(s) and single-leading-slash URLs, rejects `..`/protocol-relative, maps local paths to `/stream/image/...`.
- `composables/playerShortcuts.ts`: Space toggle play, ArrowRight/Left seek, M mute, F fullscreen, ArrowUp/Down volume; blocked when closed/collapsed/defaultPrevented/editable/interactive/modifier.
- `components/player/`: `MediaPlayer.vue` (floating or embedded; accepts `subtitle`, `copySymbol`, `eventRecordings`, `recordingId` and `autoplay`, passing mapped recordings to `PlayerHeader`; `PlayerHeader` shows the subtitle instead of `title` when present (falling back to `title`), all event `copy_symbol` chips when available; clicking a chip either plays the active recording or emits `select-recording` so pages navigate to the chosen recording URL and schedule autoplay through `composables/mediaAutoplay.ts`; emits `segment-change`, `ended`, `ready`, `timeupdate`, `close`, `toggle-dock`, `toggle-playlist`, `add-segment`, `delete-segment`, `update-segment`, `navigate-full`, `select-recording`), controls/header/playlist/icon/video screen/resize handles; `composables/playerRecordings.ts` maps backend `event_recordings` rows to player sources/posters/labels via `toPlayerRecordings`.

## Reader and Manuscripter frontend

- `composables/readerStore.ts`: singleton via `useReaderStore()`; state `currentNode`, `entity`, `type`, `hierarchy`, `searchResults`, `fontSize` (localStorage `reader_font_size`, default 18), `theme` (`reader_theme`, default `light`), `isFullscreen`, `isTocOpen` (true), `isSearchOpen`, `isFullView`, `activeChildId`, `scrollProgress`, `bookmarks` (`reader_bookmarks`, validated by `parseStoredBookmarks`), `isLoading`, `isMediaVisible`; computed `activeList` (search results when search open & non-empty else hierarchy), `activeNodeIndex`, `prevNode`, `nextNode`; actions `init`, `navigate` (Inertia router visit with `preserveState`/`preserveScroll`), `setFontSize`, `setTheme`, `toggleMedia`, `toggleToc`, `toggleSearch`, `toggleFullscreen`, `savePosition` (POST `/api/reader/position` only when entity exists; includes node slug, scroll_offset), `setSearchResults`, `toggleBookmark`.
- `readerTheme.ts`: themes `light`, `dark`, `sepia` class sets; `useTheme()` applies `theme-light|theme-dark|theme-sepia` class to `document.documentElement` while consumers are mounted, restores previous root classes on dispose.
- `readerSearch.ts`: `escapeHtml`, `escapeRegExp`, `highlightSnippet` (max query length 120; wraps matches in `<mark>`).
- `readerShortcuts.ts`: RTL-aware arrow previous/next, `F` fullscreen, `T` TOC, `/` search (only authenticated), `Ctrl/Cmd+,` settings; ignores editable targets and modifiers.
- `mediaSyncBounds.ts`: `resolveSegmentBounds` fills missing end from next segment start (last stays open); `isTimeInSegment`; `segmentProgressPercent`.
- `components/reader/`: `ContentView`, `MediaSync` (renders header/body for each segment, scrolls active/selected segment into view, click navigates/seek), `ProgressBar`, `ReadingControls` (focus trap/inert background), `SearchPanel` (500 ms debounce, calls `/reader/{type}/{slug}/search`, ignores stale responses), `TableOfContents`.
- `pages/Reader/Show.vue`: restores `reading_position.scroll_offset` on mount only for authenticated readers when the saved `node_slug` or current `active_slug` is empty, or the two match; ignores stale offsets from another node.
- `composables/manuscriptStore.ts`: singleton `useManuscriptStore()`; state `manuscript`, `siblings`, `shotNumber` (1), `versionShots`, `activeSlug`, `viewMode` (`list|grid|default`, default list), `isCompareMode`, `selectedVersionIds` (defaults main id), `panelWidths`, `zoomLevel` (1), `isPanning`, `windowWidth` (1024); getters `allVersions` (main + siblings with labels catalog_number/work_code/title), `displayedVersions`, `totalPages`, `getPageUrl` (falls back page image_url -> metadata image_url -> file_path -> cover_path -> `/stream/image/`), `getVersionShot`; actions `reset`, `setResource` (resets view state and maps initial child id/slug to shot), `setShot`, `maxPagesForVersion`, `clampShotForVersion`, `ensureVersionShot`, `setVersionShot`, `setZoom` (clamped 0.5–3.0), `zoomIn`, `zoomOut`, `resetZoom`, `toggleVersionSelection`, `distributeWidths`, `setCompareMode` (auto-selects first two versions, initializes each selected version shot clamped from the global shot, switches to list view, and restores the kept version shot while clearing `versionShots` on exit). `ManuscriptVersionData` includes optional `copy_symbol?: string | null` and `original_title?: string | null`; `allVersions` labels prefer trimmed `copy_symbol`, then `original_title`, before the existing `catalog_number`/`work_code`/`title` fallback, and ordering remains unchanged.
- `components/manuscripter/`: `ManuscriptClient` dispatches `DefaultView`, `GridView`, or list mode (`SingleView`/`CompareView`), syncs `activeChildId` -> shot (updating only the main copy's shot in compare mode), emits `navigate` for page deep links, ignores first-shot initial load; header shows `original_title` with `title` fallback without slug/work code, keeps per-copy shot inputs + `aria-pressed`/focus-visible states, and resets invalid shared shot input values; compare mode hides the shared single-shot input/footer filmstrip and `CompareView` renders per-panel page filmstrips with pinned previous/next buttons and shot counters (plus filename overlay and independent resize handles); footer controls mode/versions/shot/zoom; `useManuscript.ts` `parseFilename` and RTL-aware `calculateResize` (rejects panel < 10%).

## Cockpit frontend

- `composables/useAdminCockpit.ts`: contracts mirror `cockpit.rs` rows (`ManuscriptRow`/`AudioRow`/`VideoRow` include `copy_symbol: string | null`); `rowsOf`/`metaOf` tolerate envelope or bare arrays; `viewCatalog` keys: books, manuscripts, audios, videos, authors, publishers, categories, tags, collections, series, topics, studio-books, studio-manuscripts, studio-audios, studio-videos, versions, stats, ops, users, activities, deletions, commands; `viewGroups`: Library, People, Taxonomy, Studio, System; `resolveViewKey(hash)` accepts flat (`#books`) or grouped (`#library/books`) and defaults `stats`; `parseCockpitQuery(url)` parses `page` (default 1), `per_page` (clamp 1..100, default 25), `status`, trimmed `search`, `sort`, `direction` (`asc|desc`), `category`; `useAdminCockpit(data)` manages hash routing via `history.replaceState` while preserving `history.state` (and syncs `hashchange`/`popstate`), mobile nav/sidebar state (`adminCockpitSidebarCollapsed` in localStorage), accordion groups, and asset resolvers.
- `pages/AdminDashboard/Index.vue`: switches views (`StatsView`, library/people/system/studio/taxonomy views, `OpsView`, `CommandsView`) based on hash; passes filters, stats, status metadata.
- `AdminDashboard/assets/*.ts`: per-asset column configs (`library`, `people`, `studio`, `taxonomy`, `system`, `dbColumns.ts`) built on `dbColumns` specs with raw database columns; manuscript/audio/video specs include `copy_symbol` (`رمز النسخة` / `رمز التسجيل`, `sortKey` equal to the label, `sortInitial: 'asc'`), `library.ts` exposes matching sort options and `cards.meta` entries with icon `🏷️`, and `studio.ts` reuses the same column specs unchanged; `CommandsView` has the fixed five-command whitelist and confirmation for destructive `db:seed`; `OpsView` implements browser for `/api/system/list-files` and maintenance shortcuts.

## Tables and forms

- `components/shared/`: `IndexTable.vue` slot-driven simple table (columns/rows/empty) with an `overflow-x-auto` wrapper and default `min-w-[48rem]` table width overridable via `minWidthClass` (e.g. `min-w-[44rem]` on `Manuscripts/Index`), `IndexPagination.vue` renders the nav only when at least one link has a URL and is not the active page (empty links or single active page hide it), `FileUploadField.vue` (upload field with progress/validation using `resourceUpload`).
- `components/table/`: `AssetTable.vue` generic server/static table orchestrator (rows/meta from props, query navigation via `useTableQuery`, injected status metadata, slots `cell-*`; renders the title block beside one embedded `TableToolbar` inside a unified header card, where the primary row groups search, page size, table/cards toggle, record count and create action and the secondary row groups status chips, category, sort and column picker; keeps the compact height on `lg+` and stacks on smaller screens, with the table/cards and pagination below; shared `TableShell` wraps the `<table>` in an `overflow-x-auto` container so wide cockpit tables scroll horizontally on narrow screens), `DataTable.vue` with `TableShell` context injection, `TableHead/TableBody/TableRow/TableCell/TableHeaderCell`, `TableToolbar` (search, page size, table/cards toggle, `toolbar-actions` slot, filter slots and clear action; standalone card chrome by default, removed when `embedded`), `FilterSelect`, `SortSelect`, `StatusFilter` (status chips; `wrap=false` keeps them on one line inside an `overflow-x-auto` row), `ColumnPicker`, `BulkActions`, `TablePagination`, `TableEmptyState`, `TableLoadingState`, `AssetCards`, `AttachTaxonomyModal`, `cellRegistry` (`registerCell`/`getCell`), built-in cells (`ActionsMenu`, `DateCell`, `EmptyCell`, `EntityLink`, `StatusBadge`, `ThumbnailCell`), and `tableLocalRows.ts` for client-side search/filter/sort/pagination (`DEFAULT_LOCAL_PER_PAGE = 25`).
- Forms use Inertia `useForm` pages with shared `FileUploadField` and `AttachEntityModal`; navigation links use Inertia `<Link>`.

## Test coverage map (frontend)

186 Vitest files under `resources/js/**/__tests__/` cover:

- Architecture (`__tests__/architecture.test.ts`): ownership map, import directions, test mirroring, naming, forbidden globals.
- Layouts (`layouts/__tests__`): app shell/sidebar/theme/navigation/status; standalone pages inside AppLayout.
- Composables (`composables/__tests__`): store, HTTP clients, locks, editor/save lifecycle, media/player source/shortcuts, reader store/search/shortcuts/theme/contract, manuscript store/helpers/upload, cockpit helpers, table query/contracts/selection, version history, confirm dialog, studio content process/navigation/media deletion.
- Editor components (`components/editor/**/__tests__`): commands, marker schema, structure extensions, heritage node views/commands, footnote types/json/bodies/store, full-view splitting, drag upload/handle menu, slash command menu/suggestions, toolbar/groups including scientific group.
- Player/reader/manuscripter/table/shared/resources component tests.
- Pages (`pages/**/__tests__`): every CRUD page area (including `Manuscripts/Index` desktop/mobile rendering, search accessibility, local/server validation, processing state and empty states), Auth, Dashboard/Dashboard cockpit views, Search, Reader, Studio components, Deletions/Activities, Error.

Use `npx vp test` to run, `npx vp test list` to enumerate, or pass a file filter. See [Testing](testing.md).
