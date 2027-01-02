# Frontend

[Back to documentation index](README.md)

Detailed API/prop/composable/component reference: [Frontend reference](frontend-reference.md). File map: [Code map](code-map.md).

## Stack and bootstrap

- **Inertia v3 + Vue 3 (`^3.5.47`) + TypeScript (`^5.9.3`) + Tailwind CSS v4 (`^4.3.3`)**, built with Vite Plus (`vite` override `@voidzero-dev/vite-plus-core@8.3.8001`, plugin `laravel-vite-plugin`, `@inertiajs/vite`, `@vitejs/plugin-vue`, `@tailwindcss/vite`).
- Tiptap (`@tiptap/core`, `vue-3`, `starter-kit`, heading, paragraph, placeholder, text-align, pm) powers the studio editor.
- `resources/js/app.ts`: `createInertiaApp({ serverHead: true, progress: { color: '#F53003' } })`; global Inertia `before` hook carries a validated `/superadmin/dashboard` `return_to` through entity pages and sends it as `X-Cockpit-Return-To` on mutations; in dev, listens to `laravel:restarted` on `document` and calls `router.reload()`.
- `resources/views/app.html`: RTL template (`<html lang="ar" dir="rtl">`), Cairo font link, theme bootstrap script (`localStorage.theme`, fallback `prefers-color-scheme`, toggles `dark` class), `vite("resources/js/app.ts", "resources/js/pages/" ~ page.component ~ ".vue")`, `{{ inertia_head }}`, `{{ inertia }}`.
- `resources/css/app.css`: Tailwind v4 entry (no Tailwind JS config; `@tailwindcss/vite` plugin).
- `src/http/middleware/handle_inertia_requests.rs` supplies shared `name`, `status`, sanitized `auth.user`; `configure` sets `encrypt_history(true)`; error page component `Error`.

## Architecture ownership and import rules

`resources/js/ownershipMap.ts` is enforced by `resources/js/__tests__/architecture.test.ts`:

- **Domains:** `studio`, `editor`, `player`, `reader`, `table`, `manuscripter`, `cockpit`, `resources`.
- **Shell owners:** `layouts`, `shared`, `entry` (`app.ts`, `ownershipMap.ts` plus shared utilities).
- Every non-test `.ts`/`.vue` module under `resources/js` must have exactly one owner in `MODULE_OWNERSHIP`; stale entries or unclassified modules fail the test.
- Module category derives from location: `pages/<feature>` -> `page:<owner>`, `components/<feature>` -> `component:<owner>`, `composables/*` -> `composable:<owner>`, plus `layouts`, `shared`, `entry`.
- Allowed import directions:
  - `page:<domain>` -> same-domain page/component/composable or `shared`.
  - `component:<domain>` -> same-domain component/composable or `shared`.
  - `composable:<domain>` -> same-domain composable or `shared`.
  - `layouts` -> `layouts`; `shared` -> `shared`; `entry` -> `entry`.
- Existing cross-domain imports are frozen in `ARCHITECTURE_ALLOWLIST` (baseline 124 entries). The test rejects new violations/stale edges and says baseline may only shrink.
- Additional assertions: no implicit axios/route globals; every test file under `__tests__` mirrors a nearby subject or appears in `TEST_SUBJECT_OVERRIDES`; naming patterns `use<Capability>.ts`, `<domain>Store.ts`, `<domain>Api.ts`, `<domain>Contracts.ts`, `<domain>Lock.ts`, `<domain><Thing>.ts`, `PascalCase.vue`, with frozen legacy exceptions in `LEGACY_NAMING_EXCEPTIONS`.

When adding/moving modules: update `ownershipMap.ts`, keep imports within allowed directions (or fix dependency rather than extending allowlist), add/co-locate tests, and run `npx vp test resources/js/__tests__/architecture.test.ts`.

## Page inventory and props

| Area | Pages | Notes |
| --- | --- | --- |
| Auth | `Auth/Login.vue`, `Auth/Register.vue` | Inertia `useForm`, Arabic RTL styling, shared URL props |
| Main | `Dashboard.vue`, `Search/Index.vue`, `Error.vue` | Dashboard uses shared auth; Search submits GET `/search?q=`; Error renders Inertia error props |
| Library CRUD | `Books/`, `Manuscripts/` (Index/Create/Edit/Show + Viewer), `Audios/`, `Videos/` | Server-paginated Index with `filters`; `Manuscripts/Index` renders an `xl+` table and mobile cards with accessible search controls, local/server validation errors and processing state; forms receive option arrays (including base audio/video options) and provenance fields; Show renders relations/counts/playback fields and read-only provenance metadata |
| Supporting CRUD | `Authors/`, `Publishers/`, `Bookers/`, `Categories/`, `Topics/`, `Series/`, `Collections/`, `Tags/`, `Languages/`, `Shelves/` | Standard Inertia pages; category/topic/series forms get parent options; series/collections show attach modal/options; series Show shows parent/kind/children |
| Interactions | `Comments/`, `Notes/` | CRUD pages with entity/status/color options; private notes filtered server-side |
| Audit | `Activities/`, `Deletions/` | Read-only index/show |
| Studio | `Studio/Show.vue` + layout/panes/modals | Full-screen workspace outside `AppLayout` |
| Reader | `Reader/Show.vue` | Full-screen/flexible reader with TOC/search/player |
| Cockpit | `AdminDashboard/Index.vue`, `AdminDashboardNavbar/Sidebar`, `views/*`, `assets/*` | Hash-routed sections inside dedicated shell |

Exact prop field lists are in [Frontend reference](frontend-reference.md#page-prop-contracts) and handler outputs in [HTTP handler reference](handler-reference.md).

## Layouts and navigation

- `layouts/AppLayout.vue`: `dir="rtl"`, `<Head :title>`, collapsible sidebar (`isSidebarOpen` persisted in `localStorage` as `'true'`/`'false'`), mobile overlay/drawer with inert main content and focus trap/closed-sidebar inert state, `AppNavbar`, main card, flash `status` banner (`role="status"`, `aria-live="polite"`) from `usePage().props.status`, `<slot />`.
- `layouts/navigation.ts`: `buildNavigation(auth)` groups:
  - main: dashboard, search
  - library: books, manuscripts, audios, videos
  - people: authors, publishers, bookers
  - organization: categories, topics, series, collections, tags, languages, shelves
  - community: comments, notes
  - studio (if `can.access_studio`): `/studio/resume`
  - system (if any): cockpit only for `role === 'super_admin'`; activities/deletions only if `can.view_audit_logs`
- `ThemeToggle.vue`: theme persistence (`localStorage.theme`), initial root `dark` class applied by inline script in `app.html` to avoid flash; toggle updates class/storage.
- `GlobalSearch.vue`: top-bar search navigates to `/search?q=...` (trimmed, ignores empty); `UserMenu.vue`: user display/logout; `AppSidebar.vue`/`AppNavbar.vue`: responsive shell.

## State and API patterns

No Pinia; stores use `createStore()` (`composables/store.ts`) which wraps ref properties with getter/setter accessors (readonly computed getters stay getter-only) and module-level singleton instances:

- `useEditorStore()` (`editorStore.ts`): studio document state, dirty tracking, commands, save payload/mutex, lock-token integration. Used by `StudioLayout` with `useEditorSave({autoStart:true})` (30s autosave + best-effort unmount flush).
- `useMediaStore()` (`mediaStore.ts`): floating/embedded player layout, media/segments, seek requests, time/duration mirror; `useMedia.ts` binds HTML5 media element events/controls.
- `useReaderStore()` (`readerStore.ts`): reader entity/hierarchy/search/theme/font/bookmarks/TOC/fullscreen/position; `useTheme()` from `readerTheme.ts` applies `theme-light|dark|sepia`.
- `useManuscriptStore()` (`manuscriptStore.ts`): main + sibling versions, shot/page navigation, grid/list/default/compare view state, zoom/pan.
- `useStudioLock()` / `useDocumentLock()`: shared module-level lease state + heartbeat timers (30s heartbeat, 45s TTL, 1500ms release timeout, conflict payloads, late-token release); `resolveStudioLockNodeId` rejects `full`/non-UUID.
- `useAdminCockpit()`: hash routing (`#stats`, `#books`, `#library/books` etc.), sidebar/accordion state, query parsing, typed row/meta helpers.
- Shared HTTP: `useHttp.ts` (`request`, `csrfToken`, `failureMessage`), `studioApi.ts` (`requestJson`, `StudioApiError`, `xsrfToken`, `failureMessage`), `systemApi.ts` re-exports.
- Shared UI helpers: `confirmDialog.ts` (accessible Promise modal with theme-aware surfaces, `aria-describedby` wiring and 44px action buttons), `useTableQuery.ts` (query string navigation + page reset, debounced callback), `useBulkSelection.ts` (soft-delete gated), `resourceIndex.ts` (safe paginator labels), `resourceUpload.ts` (XHR upload with progress/CSRF and client validation matching server limits).
- Navigation back controls: `AppNavbar.vue` shows a back button on layout pages (cockpit return target or history fallback), `StudioLayout.vue` has a header back button, and `ManuscriptHeader.vue` shows a back link in the standalone viewer; cockpit views preserve Inertia history state across hash changes and restore it on `popstate`.
- Shared contracts: `studioContracts.ts` mirrors Rust studio types/enums/lock payloads; `useAdminCockpit.ts` mirrors cockpit rows/pages/filters; `tableContracts.ts` defines column/card/filter/bulk/asset-table configs; `readerContract.ts`/`mediaSyncBounds.ts` normalize player/segment data.

## Component domains

- **Editor (`components/editor/`):** `EditorSurface.vue` Tiptap surface + custom structure heading/paragraph extensions preserving marker attributes, `SegmentLink`, footnotes (extension/store/json/bodies/types/modals/editor), heritage poetry/Quran nodes + modals/node views, file attachment node, drag/drop upload + drag handle, slash commands (`CommandExtension`/`CommandList`/`commandMenu`/`SuggestionUtils`), bubble/floating menus, toolbar + groups + `toolbarItems.ts`, `editorCommands.ts` command registry (`bold`, `italic`, `strike`, headings, lists, code blocks, blockquote, horizontal rule, undo/redo, alignments, mark/node clearing, heritage inserts), export modal/formats (HTML/JSON/text), full-view splitter (`splitFullView.ts`).
- **Player (`components/player/`):** `MediaPlayer.vue` floating/embedded, controls/header/playlist/icon/video screen/resize handles; source resolution `buildPlayerSource`; shortcuts.
- **Reader (`components/reader/`):** `ContentView`, `MediaSync`, `ProgressBar`, `ReadingControls`, `SearchPanel`, `TableOfContents`.
- **Manuscripter (`components/manuscripter/`):** `ManuscriptClient` dispatcher, `DefaultView`, `GridView`, `SingleView`, `CompareView`, header/footer; RTL resize math and filename parsing.
- **Table (`components/table/`):** generic `AssetTable.vue` orchestrator (title block beside one embedded `TableToolbar` inside a unified header card: primary row = search/page size/view toggle/count/create, secondary row = statuses/category/sort/columns) + `DataTable` primitives (`TableShell`, head/body/row/cell, toolbar, filters, status/sort/column picker, bulk actions, pagination, empty/loading, cards, taxonomy attach modal, cell registry/cells, local static table helpers).
- **Shared/resources (`components/shared/`, `components/resources/`):** `IndexTable.vue`, `IndexPagination.vue`, `FileUploadField.vue`, `AttachEntityModal.vue`.

## Styling and RTL

- Root and main shells set RTL (`dir="rtl"`), Arabic labels/messages, Cairo font; layout/component math handles RTL (manuscript resize sign, reader arrow keys, sidebar margin).
- Tailwind v4 utilities, CSS variables/theme classes (reader themes, cockpit variables/classes), dark mode via `dark:` classes and root `.dark`; responsive sidebar/drawer, table/card views, split panes.
- Accessibility practices: dialog roles/modal focus in `confirmAction`, ARIA labels/buttons in components, keyboard shortcut guards ignoring editable targets, progress bars/controls with labels (covered by frontend tests).

## Build, formatting, test configuration

`vite.config.ts`:

- `lint`: ignores `public/**`, `bootstrap/ssr/**`, `storage/**`, `target/**`; options `denyWarnings: true`, `typeAware: true`, `typeCheck: true`.
- `fmt`: `printWidth: 120`, `tabWidth: 4`, `singleQuote: true`; ignores `**/*.md`, `resources/views/**`.
- `test`: include `resources/js/**/__tests__/**/*.test.ts`, `restoreMocks: true` (Vitest bundled with Vite Plus; tests use `@vue/test-utils` and `happy-dom`).
- Plugins lazy-loaded: `laravel({ input: 'resources/js/app.ts', refresh: ['resources/views/**'], detectTls: false })`, `inertia()`, `vue()`, `tailwindcss()`.
- Dev server host `localhost`; watcher ignores `**/storage/**`, `**/target/**`.

Scripts (`package.json`): `dev` (concurrently server/queue/vite), `dev:server`/`dev:queue`/`dev:vite`, `build` (`vp build`), `build:ssr` (`vp build && vp build --ssr`), `ssr` (`node bootstrap/ssr/app.js`), `types:check` (`vue-tsc --noEmit`), `check` (`vp check`), `check:fix` (`vp check --fix`). There is no package `test` script; use `npx vp test`.

SSR: set `INERTIA_SSR=true`, build with `npm run build:ssr`, run `node bootstrap/ssr/app.js`/`npm run ssr` alongside the Rust server; otherwise client-side Inertia rendering only.

## Test coverage overview

186 frontend test files mirror source modules: `resources/js/__tests__/architecture.test.ts` plus `__tests__` beside layouts, composables, components (editor/player/reader/manuscripter/table/shared/resources), and pages (CRUD/Auth/AdminDashboard/Studio/Reader/Search/etc.). See [Testing](testing.md) and [Frontend reference](frontend-reference.md#test-coverage-map-frontend).
