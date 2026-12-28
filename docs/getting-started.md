# Getting Started

[Back to documentation index](README.md)

This guide covers installing, configuring, migrating, seeding, running, and troubleshooting EntityRev locally.

## Requirements

| Requirement | Version/source | Notes |
| --- | --- | --- |
| Rust | 1.99+ (`Cargo.toml` `rust-version = "1.99"`, edition 2024) | Cargo builds backend binary/library `app`; `build.rs` tracks `database/migrations` |
| Node.js | `^22.18.0 \|\| ^24.11.0 \|\| >=26.0.0` (`package.json` engines) | npm used for frontend deps and scripts |
| PostgreSQL | With `ltree`, `pg_trgm`, and `vector` (pgvector) | Extensions are created by the first migration; CI uses `pgvector/pgvector:pg17` |
| Laravel CLI | Optional (`laravel --version` prints CLI version; `laravel list` lists app commands) | Without it run `cargo run -- <command>` |
| Build toolchain | Cargo/Rust toolchain + platform libraries needed by dependencies | `mimalloc` is global allocator; dev debug profile is `line-tables-only` for app and disabled for deps |

## 1. Install frontend dependencies

```sh
npm install
```

(CI uses `npm ci` with `package-lock.json`.)

## 2. Configure the environment

```sh
cp .env.example .env
laravel key:generate
```

- `key:generate` creates `.env` from `.env.example` when missing and writes `APP_KEY`. It refuses to replace a non-empty key unless `--force` is passed (`--show` prints a generated key without modifying files).
- `.env.example` is a template with starter/optional integration variables; `.env` is git-ignored. `.env.testing` is tracked for tests.
- Important variables for local development:

| Variable | Purpose / default | Notes |
| --- | --- | --- |
| `APP_NAME`, `APP_ENV`, `APP_KEY`, `APP_DEBUG`, `APP_URL` | App identity/key/debug/base URL | `.env.example`: `APP_ENV=local`, `APP_DEBUG=true`, `APP_URL=http://localhost:8000`; keep `APP_URL` aligned with the URL you open |
| `DB_CONNECTION`, `DATABASE_URL` | Database driver/connection | Example default `postgres` / `postgres://postgres@127.0.0.1/laravel`; `src/config/database.rs` also adds the `postgres` connection and applies env |
| `LOG_CHANNEL`, `LOG_LEVEL` | Logging | Example `stderr`, `info`; `tracing` writes app errors/info |
| `SESSION_DRIVER`, `SESSION_TABLE`, `SESSION_LIFETIME`, `SESSION_ENCRYPT`, `SESSION_CONNECTION` | Sessions | Example uses database sessions (`SESSION_TABLE=sessions`); tests use memory; `rust_sessions` table exists as alternate schema |
| `CACHE_STORE`, `DB_CACHE_*` | Cache | Example uses database cache; tests use memory |
| `QUEUE_CONNECTION`, `DB_QUEUE_*`, `DB_QUEUE_FAILED_*` | Queues | Example uses database queues + `jobs`/`failed_jobs` tables; tests use `sync` |
| `BROADCAST_CONNECTION`, `REVERB_*`, `VITE_REVERB_*` | Broadcasting/Reverb placeholders | Example uses `log` broadcast |
| `FILESYSTEM_DISK`, `MEDIA_ROOT` | Storage | Uploads use framework `public` disk (`storage/app/public`); `/stream/*` reads `MEDIA_ROOT` (default `storage/app/public`, relative resolved against app base path) |
| `MAIL_MAILER`, `MAIL_FROM_*`, `RESEND_API_KEY`, `SMS_*`, `TELNYX_*`, `SLACK_*`, `AWS_*`, `SQS_*` | Optional integrations | Present in `.env.example`; no application handlers/mailables found in `src/` |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`, `OTEL_EXPORTER_OTLP_TRACES_HEADERS` | OTLP traces | Commented example in `.env.example`; `opentelemetry` Cargo feature enabled; tests set `OTEL_SDK_DISABLED=true` |
| `INERTIA_SSR` | SSR toggle | Example `false`; set `true` with SSR build/server |

- Framework server settings (available from framework config): `SERVER_HOST` (default `127.0.0.1`), `SERVER_PORT` (default `8000`), `SERVER_SHUTDOWN_TIMEOUT`, `SERVER_MAX_CONNECTIONS`, `SERVER_IDLE_TIMEOUT`.
- `src/config/services.rs` defines an example `Sentry { dsn }` section reading `SENTRY_DSN`; no Sentry crate/init is wired in the app.
- Redis variables in `.env.example` are not backed by an enabled `redis` Cargo feature currently (`Cargo.toml` enables `database-postgres`, `inertia`, `opentelemetry`).

## 3. Prepare PostgreSQL

Migrations register via `migrations!` in `src/app.rs`; `build.rs` reruns build on migration changes.

The first migration (`database/migrations/0001_01_01_000001_enable_postgresql_extensions.rs`) runs:

```sql
CREATE EXTENSION IF NOT EXISTS ltree WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
```

Requirements:

- The connection role must be allowed to create extensions (or extensions must already be installed in the database). pgvector must be available in the PostgreSQL installation.
- Development database: role/server in `DATABASE_URL` reachable; `laravel migrate` offers to create a missing database when permitted.
- Test database (`.env.testing`):
  - Connection: `postgres://entity_adapter:entity_adapter@127.0.0.1:5432/entity_rust_test`.
  - `src/testing.rs` refuses to run unless the database name in `DATABASE_URL` is exactly `entity_rust_test`.
  - `refresh_database()` creates numbered copies of the test database (for example `entity_rust_test_1`) and rolls back per test; the role needs permission to create databases and extensions in the test copies.
  - `src/testing.rs` reads `DATABASE_URL` from process env, else `.env.testing`, else `.env`.

Example local SQL matching `.env.testing`:

```sql
CREATE ROLE entity_adapter LOGIN PASSWORD 'entity_adapter' CREATEDB;
CREATE DATABASE entity_rust_test OWNER entity_adapter;
-- Run as a PostgreSQL superuser; local test role only (pgvector's `vector` extension is not trusted).
ALTER ROLE entity_adapter SUPERUSER;
```

Use a local role with sufficient privileges for extension creation, or adjust `.env.testing` while keeping the database name exactly `entity_rust_test`. CI reproduces this setup with a `pgvector/pgvector:pg17` service container whose service user is a superuser.

## 4. Migrate and seed

```sh
laravel migrate
laravel db:seed
```

- `laravel migrate --seed` seeds after migrating.
- `laravel migrate:fresh --seed` drops all tables in the configured database, reruns migrations, and seeds. Use only on a local/dev database.
- The default `database` seeder runs in order: `users`, `languages`, `taxonomy`, `library`, `content`, `interactions`; seeders use `first_or_create`/stable keys and are idempotent.

Seeded development dataset (asserted by `tests/seeders.rs` on `db:seed`):

| Entity | Count | Notes |
| --- | --- | --- |
| Users | 14 | admin + one account per role + inactive account |
| Languages | 15 | includes RTL/LTR languages |
| Categories | 12 | hierarchy with `quran-sciences`, `hadith`, `arabic-language`, etc. |
| Topics | 11 | hierarchy under `sharia-sciences`, `linguistic-sciences`, etc. |
| Tags | 15 | free tags |
| Series | 5 | hierarchy with `kind` (`tafsir-lessons` → `tafsir-fatiha`) |
| Books | 8 | including `sahih-al-bukhari`, `al-itqan`, `alfiyyat-ibn-malik`, etc. |
| Manuscripts | 6 | including `sahih-bukhari-manuscript` work code `MS-BUKHARI-01` |
| Audios | 7 | including `audio-grammar-intro` and base/revised pair (`audio-tafsir-fatiha` → `audio-tafsir-fatiha-revised`) |
| Videos | 6 | including `video-usul-tafsir` and base/approved pair (`video-usul-tafsir` → `video-usul-tafsir-approved`) |
| Publishers | 4 | including `risala-publishers` |
| Versions | 8 | editions linked to works |
| Content nodes | 15 | trees for seeded book/manuscript/audio/video entities, all with `last_editor_id` set |
| Comments | 5 | approved/pending/flagged/reply examples |
| Notes | 5 | private/public and highlight colors |
| Activities | 6 | audit example rows |
| Deletions | 2 | trash snapshots |

Seed content includes a seeded `sahih-al-bukhari` tree (`volume-1` -> `kitab-al-iman` -> chapters with revisions), manuscript folios/pages, audio/video timed segments, and intro nodes for other books.

### Seeded development accounts

Local-only accounts created by `users` seeder:

| Email | Password | Role |
| --- | --- | --- |
| `admin@admin.com` | `password` | `super_admin` |
| `<role>@entityrev.test` | `password123` | One per `UserRole`: `super_admin`, `system_auditor`, `backup_operator`, `chief_editor`, `editor`, `cataloger`, `transcriber`, `academic_reviewer`, `verified_researcher`, `researcher`, `subscriber`, `guest` |
| `inactive@entityrev.test` | `password123` | inactive `guest` (login and active middleware reject) |

## 5. Run the development processes

```sh
npm run dev
```

`package.json` runs `concurrently --kill-others --names server,queue,vite`:

| Process | Command | Details |
| --- | --- | --- |
| server | `concurrently` -> `npm run dev:server` -> `nodemon ... --exec "cargo run"` | Watches `src`, `database/migrations`, the configured schema directory, `Cargo.toml`, `Cargo.lock`, `.env` (`rs,sql,toml,lock,env`), 300 ms delay, SIGTERM restart |
| queue | `npm run dev:queue` -> `nodemon ... --exec "cargo run --quiet -- queue:work"` | Same watcher/delay; runs database queue worker |
| vite | `npm run dev:vite` -> `vp dev` | Vite dev server on host `localhost`; watches resources, ignores `storage/` and `target/` |

Individual processes can be started separately. Save a backend/migration/env file to rebuild and restart server + queue; frontend saves hot-reload via Vite. `.env` changes are watched too.

Server behavior:

- `src/main.rs` initializes `mimalloc` and calls `app::configure().run()`.
- `src/app.rs` boot hook executes `SELECT 1`; server fails startup if DB is unreachable.
- Default bind: `127.0.0.1:8000`. Override with `SERVER_HOST`/`SERVER_PORT` or `laravel serve --host <ADDRESS> --port <PORT>`.
- `/` redirects `/login`; `/up` health endpoint; fallback 404 handler for unknown paths.
- Inertia middleware shares `name`, `status`, sanitized `auth.user`, enables history encryption, error page `Error`.

### Scheduler

`npm run dev` does not start the scheduler. Run separately:

```sh
laravel schedule:work
```

`src/console/mod.rs` defines:

- `inspire` — hourly.
- `studio:cleanup-locks` — every minute (`src/console/cleanup.rs` deletes expired node/document locks and node locks of deleted users via `cleanup_orphaned_locks()`, deletes expired document locks, and processes pending tree operations; prints counts).

Inspect with `laravel schedule:list` or run one pass with `laravel schedule:run`.

## Common commands

| Task | Command |
| --- | --- |
| Start all dev processes | `npm run dev` |
| Start only server/queue/vite | `npm run dev:server` / `dev:queue` / `dev:vite` |
| Run console command | `laravel <command>` or `cargo run -- <command>` |
| List commands | `laravel list` |
| List routes | `laravel route:list` (supports `--path`, `--handler`, `--method`, `--middleware`, `--json`) |
| Run migrations / check status | `laravel migrate` / `laravel migrate:status` |
| Rebuild DB locally | `laravel migrate:fresh --seed` |
| Seed development data | `laravel db:seed` (optionally `laravel db:seed <seeder>`) |
| Queue worker | `laravel queue:work` (`--queue`, `--concurrency`, `--sleep`, `--max-jobs`, `--max-time`, `--stop-when-empty`) |
| Clear/prune cache | `laravel cache:clear` / `laravel cache:prune` |
| Generate app key | `laravel key:generate` (`--show`, `--force`) |
| Scheduler | `laravel schedule:work` / `schedule:run` / `schedule:list` |
| Run backend tests | `cargo test` or `cargo test <filter>` |
| Lint/format Rust | `cargo clippy --all-targets` / `cargo fmt` (`cargo fmt --check`) |
| Frontend type check | `npm run types:check` (`vue-tsc --noEmit`) |
| Vite Plus checks | `npm run check` / `npm run check:fix` |
| Frontend tests | `npx vp test` (list: `npx vp test list`) |
| Build client / SSR | `npm run build` / `npm run build:ssr` (run SSR: `npm run ssr` -> `node bootstrap/ssr/app.js`) |

## Troubleshooting

| Symptom | Likely cause / check |
| --- | --- |
| Server exits at boot | Boot hook `SELECT 1` failed: check PostgreSQL is running, `DATABASE_URL` credentials/database, and extensions exist |
| Migration fails creating extensions | Role lacks permission to `CREATE EXTENSION`, or `vector`/contrib extensions not installed. For the local test role: `psql -d postgres -c "ALTER ROLE entity_adapter SUPERUSER;"` (test-only) |
| Test configuration panics with `refusing to run tests` | `DATABASE_URL` database name is not exactly `entity_rust_test`; check env var, `.env.testing`, `.env` |
| Tests fail creating database copies | Test role lacks `CREATEDB`; `refresh_database()` creates numbered copies |
| Tests show stale schema/migrations | Test DB copies are cached; run `touch src/app.rs && cargo test` or update migrations and rerun |
| Frontend page shows Vite manifest error | Ensure `npm run dev` (Vite running) or `npm run build` was run |
| 302 redirect to `/login` on API calls | Route is inside authenticated group; clients using JSON need session cookie/acting as user; `/api/reader/position` and studio/system APIs are inside authenticated routes |
| 419/CSRF-style JSON failure | JSON requests must include `X-XSRF-TOKEN` from `XSRF-TOKEN` cookie (`useHttp`/`studioApi` do this) |
| Media 404 | Path unsafe/escapes media root, file missing, or root mismatch with `MEDIA_ROOT`; fallback prefixes `imports/`, `videos/`, `images/` |
| Studio save returns `423` | Missing/expired/wrong node or document lock token, or another user holds lease; acquire/renew lock before saving |
| Studio full save returns `409 stale_content` | `base_content_hashes` no longer matches current child hashes; reload page |
| Frozen user gets 403 | `ensure_user_is_active` logs out and aborts; set `is_active=true` or use seeded active account |

See [Testing](testing.md) for isolated DB details, [Operations](operations.md) for configuration/CI/production, and [Development guide](development-guide.md) for implementation checklists.
