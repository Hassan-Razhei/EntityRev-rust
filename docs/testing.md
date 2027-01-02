# Testing

[Back to documentation index](README.md)

## Backend tests

Run from project root:

```sh
cargo test
cargo test <filter>
```

`tests/` contains 33 Rust test files using `#[laravel::test]` and `laravel::testing::prelude::*`. Tests exercise real HTTP routes through the application and the real PostgreSQL database with model factories/seeders; there are also small unit tests inside modules (media path safety, full-save marker parser, system command whitelist, test database name guard).

### Test application (`src/testing.rs`)

`#[laravel::test]` defaults to `app::testing::create()` -> `app::testing::configure().create()`. `configure()`:

1. Resolves `DATABASE_URL` from process env first, else `.env.testing`, else `.env`; panics with `"refusing to run tests: DATABASE_URL is not configured in the environment, .env.testing, or .env"` if absent.
2. Checks URL database name (last path segment before `?`/`#`) equals `entity_rust_test`; otherwise panics `"refusing to run tests: DATABASE_URL must name entity_rust_test, found ..."`.
3. Calls `crate::configure().for_testing(env!("CARGO_MANIFEST_DIR")).with_env("DATABASE_URL", url).with_envs(test_envs()).refresh_database()`.

`test_envs()` overrides 14 variables:

| Variable | Value | Purpose |
| --- | --- | --- |
| `APP_ENV` | `testing` | Testing environment |
| `APP_DEBUG` | `true` | Debug errors |
| `BCRYPT_ROUNDS` | `4` | Faster password hashing |
| `BROADCAST_CONNECTION` | `discard` | No broadcast side effects |
| `CACHE_STORE` | `memory` | Isolated cache |
| `FEATURE_STORE` | `memory` | Isolated feature store |
| `INERTIA_SSR` | `false` | No SSR |
| `MAIL_MAILER` | `log` | No real mail |
| `OTEL_SDK_DISABLED` | `true` | Disable telemetry |
| `QUEUE_CONNECTION` | `sync` | Queued work executes in-process |
| `SEARCH_ENGINE` | `database` | DB search engine |
| `SESSION_DRIVER` | `memory` | Isolated sessions |
| `SMS_SENDER` | `log` | No real SMS |
| `WORKFLOW_STORE` | `memory` | Isolated workflows |

`.env.testing` supplies defaults: `APP_NAME="EntityRev Rust"`, `APP_ENV=testing`, `APP_DEBUG=true`, `APP_URL=http://localhost:8001`, `DATABASE_URL=postgres://entity_adapter:entity_adapter@127.0.0.1:5432/entity_rust_test`, `SESSION_DRIVER=memory`, `SESSION_TABLE=rust_sessions`, `SESSION_COOKIE=entity_rust_session`, `BCRYPT_ROUNDS=4`, `CACHE_STORE=memory`, `QUEUE_CONNECTION=sync`, `MAIL_MAILER=log`, `BROADCAST_CONNECTION=discard`, `FILESYSTEM_DISK=local`, `INERTIA_SSR=false`, `OTEL_SDK_DISABLED=true`.

### Isolated database behavior

- `refresh_database()` gives each test a numbered copy of `entity_rust_test` (parallel-safe) and wraps each test in a rolled-back transaction.
- Copies persist between runs and are rebuilt when app/migration code changes; `touch src/app.rs && cargo test` forces rebuild after editing files read by migrations.
- Test role needs `CREATEDB` and extension creation permissions in test copies. The `vector` extension is not trusted, so the local `entity_adapter` role must be able to create it; grant this with an admin connection (local test role only, never production):

  ```sh
  psql -d postgres -c "ALTER ROLE entity_adapter SUPERUSER;"
  ```

  CI's `pgvector/pgvector:pg17` service user is already a superuser.
- Sequence counters do not reset on rollback (assert returned IDs, not fixed IDs); rows written in a test transaction are not visible to external processes/workers.
- Some tests create custom applications via `app::testing::configure().with_env(...)`: `tests/media.rs` points `MEDIA_ROOT` at per-test temp directory; other tests can override env similarly.
- No test reads/writes production/dev database due to explicit name guard.

### Backend test inventory

| File | Coverage focus |
| --- | --- |
| `smoke.rs` | `/up`, root redirect `/login`, login page Inertia component, booted callback `SELECT 1` |
| `auth.rs` | Guest redirect, login success/wrong credentials/frozen account/intended redirect/logged-in skip login, logout session end, frozen user logout+403, cockpit role gate, role middleware list, missing password validation, registration success/validation/duplicate email/logged-in skip |
| `rbac.rs` | 12 roles values/weights/labels/sectors/badges, role capability blueprint, User helper/json secret omission, 14×12=168 operation matrix, immutable audit log abilities, Inertia shared sanitized auth exact fields, exact role capabilities, guest null auth, factory user defaults |
| `schema.rs` | Extensions installed, all PHP tables + rust_sessions exist, triggers/functions preserved, category/topic ltree paths and subtree rewrites, users metadata GIN index, category path GiST index, series hierarchy columns/CHECK/FK/index, nullable `seriables.position` without default, media provenance columns/defaults/FKs/indexes, `copy_symbol` columns (max 20, nullable, Arabic comments) and full composite unique indexes, categorizables pivot unique, hardened entity-type/role checks and unique/feed/lookup indexes, cache timestamp expirations, column/constraint/index helpers |
| `seeders.rs` | `SystemCommand::DbSeed` output and exact row counts for 17 entities, seeded records values/links, idempotent second run, all content nodes edited by editor |
| `dashboard.rs` | Super-admin cockpit props visibility, forbidden roles, shared query pagination, all cockpit sections, studio lists/counters, per-asset status filter, paginator envelope, search per asset, category filter, sorting + fallback/direction (including `رمز النسخة`/`رمز التسجيل` copy-symbol sorts), page size clamp/past-end, soft-deleted hidden from lists but in deletions, relative URLs/no path leakage, null optional values (including `copy_symbol`), raw DB columns/derived values (large mapping tests including `copy_symbol`), manuscript collection/shelf fallback, deletion retention days, row db columns without secrets |
| `system.rs` | Legacy `/system/commands` redirect, forbidden non-super-admin, unknown commands rejected, sandbox path escape blocked, symlink escape rejected, whitelisted command run, sandbox listing, db:seed parse-only coverage |
| `search.rs` | Guest redirect, matches across six groups and hides deleted rows, empty term returns empty |
| `reader.rs` | Guest public book read, unknown entities/nodes 404, restricted clearance, book slug route, manuscript pages array, in-entity search, position save/move/restore/unknown entity/unknown node/negative offset, media playback fields/timed segments |
| `media.rs` | Audio/video streaming + range requests, video fallback `videos/`, manuscript image stream, missing 404, traversal rejected, symlink escape rejected (unix), active content types rejected, restricted media clearance, extensionless default MIME, percent-encoded paths |
| `uploads.rs` | Auth/upload_media permission required, all upload kinds store to expected dirs/MIME/url, invalid/missing/oversized/HTML-disguised rejected, entity forms persist uploaded paths (uses `storage::fake("public")`, `Attachment::fake_image`/`from_data`) |
| `studio.rs` | Guest/role access, editor props/tree/visual maps/manuscript payload, unknown type/slug 404, media node order + playback fields, node lock required saves/milestones, other user's lock refused, versions list/preview/restore, full-view split save, book-child save/restore, node add order, segment time limit rejection, last studio position, attachment uploads/limits/roles, resume behavior/fallback, full child route, rollback on stale focused lock, revision type filtering, lock node scoping |
| `studio_locks.rs` | Node lock acquire/renew/release + conflict for other user, expired takeover via `app.travel(46.seconds())`, per-entity document locks, entity validation, non-studio denied, document heartbeat real-entity check, expired lock cleanup |
| `segments.rs` | Create/reorder/update/delete segments, media-only validation, studio roles, end-time update/ordering, guest denial, input/entity validation, audio/video default node kinds/end times, entity scoping for update/delete |
| `versions.rs` | Version polymorphic joins/publication records, manuscript show lists editions, shelf show lists versions |
| Per-resource files: `books.rs`, `manuscripts.rs`, `audios.rs`, `videos.rs`, `authors.rs`, `publishers.rs`, `bookers.rs`, `categories.rs`, `topics.rs`, `series.rs`, `collections.rs`, `tags.rs`, `languages.rs`, `shelves.rs`, `comments.rs`, `notes.rs`, `activities.rs`, `deletions.rs` | Guest redirect; index listing/search/status/type/direction/parent filters; curator-only create form; create success/validation/unique slug/unique fields; author/category linking + missing FK rejection/partial update sync; media base self-relation + keep priority/validation (audio/video); `copy_symbol` trim/blank-to-NULL/max 20, per-`work_code`/`event_code` uniqueness including soft-deleted rows, partial-update effective-pair checks, Show payload exposure (manuscripts/audios/videos) and manuscript viewer payload `copy_symbol`; overlong manuscript index search returns `validation_error` with an empty result while a 100-character term searches normally; series parent/kind + cycle rejection + descendant-excluding parent options; show/edit/update; soft vs hard delete; restricted visibility; bulk delete role checks; hierarchy cycles; series/collection attach with nullable position + duplicate/unknown/researcher denial; comments thread/entity validation/ownership/moderation; notes private visibility/validation/highlight colors/ownership; audit list/filter/show/read-only no write routes |

### Fixtures and test helpers

- `tests/fixtures/bcrypt.json`: `{ password: "Password123!", hashes: [...] }` with bcrypt hashes at cost 10/12 (compatibility fixture; see test usage).
- Framework testing prelude provides `app.get/post/...`, `.acting_as(&user)`, `.form([...])`, `.json(...)`, `.attach("file", Attachment::...)`, response assertions (`assert_ok`, `assert_redirect_to`, `assert_inertia`, `.component()`, `.equals()`, `.missing()`, `assert_status`, headers, text), `app.travel()`, `db::query`, model factories/seeders, `storage::fake("public")`.
- Tests favor real DB + factories; only filesystem fake observed is `storage::fake("public")` in upload/studio upload tests. No `queue::fake`/`mail::fake`/`event::fake` found in tests.

## Frontend tests

Vite Plus test runner (Vitest bundled). Configuration in `vite.config.ts`: include `resources/js/**/__tests__/**/*.test.ts`, `restoreMocks: true`. No `test` npm script; run:

```sh
npx vp test
npx vp test list
npx vp test <file-or-filter>
```

186 test files co-located under `__tests__/`:

| Area | Test locations / coverage |
| --- | --- |
| Architecture | `resources/js/__tests__/architecture.test.ts`: ownership map classification/stale entries, allowed import directions + allowlist baseline, naming patterns, test subject mirroring, forbidden implicit axios/route globals |
| Layouts | `layouts/__tests__/AppLayout.test.ts`, `AppShellPages.test.ts`, `ThemeToggle.test.ts`: theme default/persistence/toggle, sidebar collapse/localStorage/group navigation/role visibility, user menu/search/status/mobile drawer/shell pages |
| Composables | `composables/__tests__/*` (38 files): store ref unwrapping, HTTP clients/failure messages/system API, confirm dialog (dark palette, `aria-describedby`, 44px action buttons), keyboard, raf coalesce, resource upload rules/upload, table query/debounce/contracts/row selection/bulk selection, studio contracts/navigation/media deletion/content process/API/locks/document locks/version history/version summaries/editor store/save lifecycle, player source/shortcuts/media store/useMedia, reader contract/search/shortcuts/store/theme/media sync bounds, manuscript store/useManuscript (including `copy_symbol` preservation), cockpit helpers |
| Editor components | `components/editor/**/__tests__` (18 files): commands, marker schema, structure extensions, heritage nodes/commands, footnote types/json/bodies/store, full-view split, drag upload/handle menu, slash command menu/suggestions, toolbar/toolbar groups/scientific group |
| Player | `components/player/__tests__` (8 files): `MediaPlayer`, controls/header/icon/menu/playlist/resize/video screen |
| Reader | `components/reader/__tests__` (6 files): content view, media sync, progress bar, reading controls, search panel, TOC |
| Manuscripter | `components/manuscripter/__tests__` (7 files): client, default/grid/single/compare views, header/footer |
| Table/shared/resources | `components/table/**/__tests__` (8 files): asset table/cards/data table/attach modal/local rows/pagination/toolbar/actions menu; shared `IndexTable`/pagination/file upload field; `AttachEntityModal` |
| Pages | `pages/**/__tests__`: CRUD page tests for all resources (Index/Create/Edit/Show, including `copy_symbol` Create/Edit/Show coverage for Manuscripts/Audios/Videos), Auth login/register, Dashboard/AdminDashboard shell (including library `copy_symbol` column/sort/card config) + 8 cockpit views, Search, Reader, Studio components/layout/lock/version panels/editor pane/reference pane/split pane/add button/deleted forwarding, Error; `Manuscripts/Index` covers desktop table + mobile cards, accessible search controls, local/server validation errors, processing state, empty states and permission-gated quick links |

## Static checks and builds

| Check | Command | CI? |
| --- | --- | --- |
| Rust formatting | `cargo fmt --check` (format with `cargo fmt`) | Yes |
| Rust lint | `cargo clippy --all-targets -- -D warnings` | Yes |
| Backend tests | `cargo test` | Yes |
| Frontend deps install | `npm ci` | Yes |
| TypeScript/Vue types | `npm run types:check` (`vue-tsc --noEmit`) | Yes |
| Frontend tests | `npx vp test --run` | Yes |
| Client build | `npm run build` (`vp build`) | Yes |
| Vite Plus format/lint/type-aware checks | `npm run check` / `npm run check:fix` | No |
| Frontend tests | `npx vp test` | No |
| SSR build | `npm run build:ssr` | No |

Local full verification before handoff:

```sh
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
npm run types:check
npm run check
npx vp test
npm run build
```

## CI workflow

`.github/workflows/rust-ci.yml` runs on push/PR to `main` and manual dispatch with `rust-ci-${ref}` concurrency cancel-in-progress. Job `rust` (`ubuntu-latest`) provisions PostgreSQL service `pgvector/pgvector:pg17` (DB `entity_rust_test`, user/password `entity_adapter`) and env `APP_ENV=testing`, `DATABASE_URL=...`, `OTEL_SDK_DISABLED=true`, `RUST_BACKTRACE=1`. Steps: checkout -> install postgresql-client if missing -> Rust stable (rustfmt, clippy) -> Cargo cache -> fmt check -> clippy `-D warnings` -> Node 24 + npm cache -> `npm ci` -> `npm run types:check` -> `npx vp test --run` (step env `LARAVEL_BYPASS_ENV_CHECK=1`, required so `laravel-vite-plugin` accepts the Vitest/Vite config under GitHub Actions' `CI=true`) -> `npm run build` -> `cargo test`.

## Documentation checks

There is no dedicated docs/link checker script in `package.json` or `Cargo.toml`. When editing Markdown, verify relative links/anchors and referenced paths manually or with an external checker; `vite.config.ts` format ignores `**/*.md`, so Markdown is not covered by `npm run check` formatting.
