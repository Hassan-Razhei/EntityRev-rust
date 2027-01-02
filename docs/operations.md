# Operations

[Back to documentation index](README.md)

## Console commands and schedule

Run commands with `laravel <command>` (or `cargo run -- <command>`); use `laravel list` and `laravel <command> --help` for live help/options.

### Application commands (`src/console/`)

| Command | Implementation | Behavior |
| --- | --- | --- |
| `inspire` | `inspire.rs` | Async handler injects `Inspiring` service and prints a quote via `console.line` |
| `studio:cleanup-locks` | `cleanup.rs` | Calls `actions::studio::locks::cleanup_expired_locks()`; SQL `cleanup_orphaned_locks()` deletes expired node locks and node locks whose user was deleted, deletes expired document locks, then processes pending tree operations via `fn_process_pending_tree_operations_batch(100)`; prints Arabic message with counts |

### Schedule (`src/console/mod.rs`)

```rust
#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();
    schedule.command("studio:cleanup-locks").every_minute();
}
```

- Local: `laravel schedule:work` (keeps running and invokes `schedule:run` each minute) or `laravel schedule:run` for one pass; inspect with `laravel schedule:list`.
- Production: single cron entry `* * * * * cd /path/to/app && ./binary schedule:run` per framework docs. Scheduler overlap locks use cache store; default local config uses database cache.

### Framework commands available (`laravel list`)

`migrate` (`--database`, `--force`, `--schema-path`, `--schema-only`, `--seed`, `--seeder`), `migrate:fresh` (same options), `migrate:status`, `db:seed` (`[SEEDER]`, `--force`), `key:generate` (`--show`, `--force`), `route:list` (`--json`, `--handler`, `--path`, `--method`, `--middleware`), `cache:clear`, `cache:prune`, `feature:purge`, `make:migration`, `schema:dump`, `queue:work`/`queue:clear`/`queue:continue`/`queue:failed`/`queue:flush`/`queue:forget`/`queue:pause`/`queue:prune-batches`/`queue:restart`/`queue:retry`/`queue:retry-batch`, `schedule:clear-cache`/`schedule:interrupt`/`schedule:list`/`schedule:run`/`schedule:work`, `workflow:*` commands, `serve` (`--host`, `--port`).

## Queues and background work

- Default example env `QUEUE_CONNECTION=database`, DB queue tables `jobs`, `failed_jobs`, `job_batches`; tests force `QUEUE_CONNECTION=sync`. `npm run dev` starts `queue:work` alongside server and Vite; watch restarts on app/migration/env changes (300 ms delay, SIGTERM).
- `queue:work` options: connection arg, `--queue=high,default`, `--concurrency` default 1, `--sleep` default 3, `--max-jobs`, `--max-time`, `--stop-when-empty`.
- **No application job classes were found under `src/`**; no app workflows/mailables found.
- **Events/listeners:** only `ExampleEvent { id: u64 }` and `handle_example` listener (`tracing::info!(id, "Example event received")`) in starter files; no handler/action dispatches events in current code.
- **Workflows:** framework route `/_workflow/resume` and workflow commands are registered, but no application workflow definitions exist in `src/`.

## Cockpit system tools

Routes under `/superadmin/dashboard` and `/api/system/*` require active `super_admin` (route middleware) and handlers re-check `ensure_system_admin` (`user.can_manage_system()`).

### Whitelisted commands

`POST /api/system/run-command` (`RunCommand { command: String }` required max 100 with Arabic messages, `#[validate(authenticated)]`). `SystemCommand::parse(name.trim())` accepts only:

| Name | Arabic label | Run behavior |
| --- | --- | --- |
| `cache:clear` | تفريغ ذاكرة التخزين المؤقت | `laravel::cache::flush()` -> `"تم تفريغ ذاكرة التخزين المؤقت بنجاح."` |
| `migrate:status` | حالة الترحيلات | Reads `database/migrations` filenames, merges batch numbers from `migrations` table if table exists (else empty), formats aligned `Migration / Batch / Status` lines (`ran`/`pending`) |
| `route:list` | قائمة المسارات | Builds app via `crate::create()`, renders `Methods / URI / Handler` table |
| `db:seed` | بذر قاعدة البيانات | Calls `seeders::database().await` -> `"تم بذر قاعدة البيانات بنجاح."` |
| `inspire` | اقتباس ملهم | Resolves `Inspiring` service and returns quote |

Response JSON `CommandOutput { command, label, output }` via `Json<...>`. Unknown name -> `422` `"الأمر المطلوب غير مسموح به. اختر أحد الأوامر المعتمدة في وحدة الأوامر."`; execution failure logs `tracing::error!(%error, command = command.name(), "system command failed")` and aborts `500` `"تعذر تنفيذ الأمر. راجع سجلات النظام لمزيد من التفاصيل."`.

Frontend `AdminDashboard/views/CommandsView.vue` mirrors these 5 definitions (descriptions, `destructive: true` for `db:seed`), asks `confirmAction` before destructive runs, posts JSON, displays real stdout/errors in console log. `OpsView.vue` offers quick shortcuts (commands from same whitelist) and file browser.

### Sandboxed file browser

`POST /api/system/list-files` (`ListFiles { path: Option<String> max 4096 }`) -> `actions::system::list_directory`:

- Sandbox root `storage/app` joined to `config.app.base_path`; canonicalizes root (404 `"مجلد التخزين غير موجود."` if missing).
- Rejects requested paths containing parent component `..` (422 `"المسار المطلوب غير مسموح به."`); resolves relative to root or accepts absolute path; canonicalizes (404 missing); requires canonical target `starts_with(canonical root)` else 422 `"المسار المطلوب خارج نطاق التخزين المسموح."`.
- Rejects non-directory target 422 `"المسار المطلوب ليس مجلداً."`; directory read errors 403 `"لا يمكن قراءة المجلد المطلوب."`.
- Returns `DirectoryListing { root, path, parent: Option<String>, items: Vec<DirectoryEntry> }`, entries `{ name, path (relative forward-slash), kind: "directory"|"file", size: Option<u64> }`; sorted directories first then case-insensitive name; symlinks resolving outside root are omitted; file sizes only for files.
- Frontend OpsView browses these listings with breadcrumbs/up button/refresh; tests cover sandbox escapes and symlink rejection.

## Configuration reference

### Config sections (`src/config/`)

| File | Settings |
| --- | --- |
| `database.rs` | `Database::from_env(env)` + `add_connection("postgres", ConnectionConfig::new("postgres://postgres@127.0.0.1/laravel"))` + `apply_env(env)`. `Database::from_env` reads default driver/URL/pool vars (`DB_CONNECTION`, `DATABASE_URL`, `DB_MAX_CONNECTIONS`, etc.) |
| `cors.rs` | CORS: paths `api/*`, methods/origins/headers Any, no origin patterns, exposed headers empty, max_age 0, credentials false |
| `media.rs` | `Media { root }` from `MEDIA_ROOT` default `storage/app/public`; relative resolved against app base by media handler |
| `services.rs` | Example `Sentry { dsn: Option<String> }` from `SENTRY_DSN` (not wired to an SDK in this repo) |

### Environment variable groups (`.env.example` + app/framework usage)

- **Application:** `APP_NAME`, `APP_ENV`, `APP_KEY`, `APP_DEBUG`, `APP_URL`. `APP_ENV` unset defaults to production per framework; production enforces trusted host from `APP_URL`.
- **Logging/tracing:** `LOG_CHANNEL=stderr`, `LOG_LEVEL=info`; commented `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`, `OTEL_EXPORTER_OTLP_TRACES_HEADERS`; Cargo feature `opentelemetry` enabled; tests set `OTEL_SDK_DISABLED=true`.
- **Server (framework):** `SERVER_HOST` default `127.0.0.1`, `SERVER_PORT` default `8000`, `SERVER_SHUTDOWN_TIMEOUT`, `SERVER_MAX_CONNECTIONS`, `SERVER_IDLE_TIMEOUT`.
- **Database:** `DB_CONNECTION=postgres`, `DATABASE_URL=postgres://postgres@127.0.0.1/laravel`.
- **Sessions:** `SESSION_DRIVER=database`, `SESSION_LIFETIME=120`, `SESSION_ENCRYPT=false`, `SESSION_CONNECTION`, `SESSION_TABLE=sessions`; `rust_sessions` migration adds alternate table; `.env.testing` uses `SESSION_DRIVER=memory` + `SESSION_TABLE=rust_sessions`.
- **Cache:** `CACHE_STORE=database`, `DB_CACHE_CONNECTION`, `DB_CACHE_TABLE=cache`, `DB_CACHE_LOCK_CONNECTION`, `DB_CACHE_LOCK_TABLE=cache_locks`.
- **Queues:** `QUEUE_CONNECTION=database`, `DB_QUEUE_CONNECTION`, `DB_QUEUE_TABLE=jobs`, `DB_QUEUE=default`, `DB_QUEUE_FAILED_CONNECTION`, `DB_QUEUE_FAILED_TABLE=failed_jobs`, `REDIS_QUEUE_CONNECTION`, `REDIS_QUEUE`.
- **Redis:** `REDIS_URL`, `REDIS_DB`, `REDIS_CACHE_DB` present in example; current `Cargo.toml` does not enable `redis` feature.
- **Broadcast/Reverb:** `BROADCAST_CONNECTION=log`, `REVERB_APP_ID/KEY/SECRET`, `REVERB_HOST=localhost`, `REVERB_PORT=8080`, `REVERB_SCHEME=http`, `VITE_REVERB_*`.
- **Filesystem:** `FILESYSTEM_DISK=local`; uploads explicitly use `public` disk (`storage/app/public`); streams use `MEDIA_ROOT` default same path.
- **Mail:** `MAIL_MAILER=log`, `MAIL_FROM_ADDRESS=hello@example.com`, `MAIL_FROM_NAME="${APP_NAME}"`, `RESEND_API_KEY`.
- **SMS:** `SMS_SENDER=log`, `SMS_FROM`, `TELNYX_KEY`, `TELNYX_MESSAGING_PROFILE_ID`.
- **Slack:** `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`.
- **AWS/SQS:** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION=us-east-1`, `AWS_BUCKET`, `AWS_USE_PATH_STYLE_ENDPOINT=false`, `SQS_PREFIX`, `SQS_QUEUE=default`, `SQS_SUFFIX`.
- **Frontend:** `INERTIA_SSR=false`.
- **Custom:** `MEDIA_ROOT`, `SENTRY_DSN` (example config), plus `.env.testing` values and `src/testing.rs` override list (see [Testing](testing.md)).
- `.env` is git-ignored; `.env.testing` is tracked and referenced by tests.

## Storage, logs, telemetry

- **Upload directories** (public disk `storage/app/public`): `covers/`, `logos/`, `thumbs/`, `books/`, `manuscripts/`, `audio/`, `videos/`, `uploads/{user_id}/` (studio attachments). `MEDIA_ROOT` must stay aligned with served media root for `/stream/*`.
- **Media stream**: `/stream/audio|video|image/{*path}` from `MEDIA_ROOT`; path sanitization/canonicalization/symlink guard; fallback prefixes `imports/`, `videos/`, `images/`; default MIME `audio/mpeg`, `video/mp4`, `image/jpeg`; `cache-control: public, max-age=31536000`; range support.
- **Logging:** `tracing` logging to stderr default; app code logs system command failures and example event info. `HandleInertiaRequests` encrypts Inertia history.
- **OpenTelemetry/Sentry:** `opentelemetry` feature compiled; configure OTLP env (see framework tracing docs / `.env.example` comment). `services.rs` Sentry section is an example; no Sentry crate/initialization in current app. Tests disable telemetry via `OTEL_SDK_DISABLED=true`.

## Production build and runbook

```sh
npm ci
npm run build
cargo build --release
# set production environment first: APP_ENV=production, APP_DEBUG=false, strong APP_KEY, real DATABASE_URL
./target/release/entity-rev-rust migrate --force
./target/release/entity-rev-rust
```

Operational checklist:

1. PostgreSQL with required extensions (`ltree`, `pg_trgm`, `vector`) and role permissions; run migrations via compiled binary `migrate --force` (avoid `laravel` wrapper compile in prod if deploying binary).
2. Set `APP_URL` to production URL (trusted host enforcement in production), `APP_ENV=production`, `APP_DEBUG=false`, secure `APP_KEY`, `DATABASE_URL`, storage paths (`MEDIA_ROOT` + public disk persistence), TLS reverse proxy as needed (app defaults HTTP; `SERVER_*` config).
3. Keep queue worker supervised (`queue:work`) and scheduler cron (`schedule:run` every minute); health check `GET /up`; graceful shutdown uses `SERVER_SHUTDOWN_TIMEOUT` (default 20s).
4. Frontend assets: `npm run build` writes `public/build` (Vite manifest used by `vite(...)`). For SSR: `INERTIA_SSR=true`, `npm run build:ssr`, run `node bootstrap/ssr/app.js` (`npm run ssr`) alongside server.
5. Persistent storage/backups are operator concerns: no backup job/route is implemented in app; `UserPolicy::manage_backups_storage`/`can.manage_backups` exist without corresponding routes. Cockpit file browser can inspect `storage/app` only.
6. Keep `activities`/`deletions` in mind: they are read-only views of seeded/imported rows; handlers do not write snapshots or audit rows.

## Continuous integration

`.github/workflows/rust-ci.yml` (name `Rust CI`) triggers on pushes/PRs to `main` and `workflow_dispatch`, permissions `contents: read`, concurrency `rust-ci-${{ github.ref }}` cancel-in-progress:

- `ubuntu-latest` job `rust` with PostgreSQL service image `pgvector/pgvector:pg17`, DB `entity_rust_test`, user/password `entity_adapter`, port 5432, `pg_isready` health check.
- Job env: `APP_ENV=testing`, `DATABASE_URL=postgres://entity_adapter:entity_adapter@127.0.0.1:5432/entity_rust_test`, `OTEL_SDK_DISABLED=true`, `RUST_BACKTRACE=1`.
- Steps: checkout; install `postgresql-client` if missing; Rust stable toolchain with `rustfmt`/`clippy`; `Swatinem/rust-cache@v2`; `cargo fmt --check`; `cargo clippy --all-targets -- -D warnings`; Node 24 setup with npm cache; `npm ci`; `npm run types:check`; `npx vp test --run` (step env `LARAVEL_BYPASS_ENV_CHECK=1` to bypass the `laravel-vite-plugin` CI HMR guard); `npm run build`; `cargo test`.
- Not in CI: `npm run check`, `npm run build:ssr` (run locally or extend the workflow); frontend tests run from the workflow via `npx vp test --run`.

## Development conventions

- Follow `AGENTS.md`/`CLAUDE.md`: resource-oriented handlers, typed validation, domain actions in `src/actions/`, models/factories/policies colocated, forward migrations, tests in `tests/`, frontend ownership map/tests.
- Installed `laravel-rust = "=0.3.0"` bundles version-matched docs; locate with:

```sh
node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs
```

Start at `<docs>/documentation.md`; online docs <https://laravel.com/rust/docs>.
- Documentation map: [docs/README.md](README.md); extension recipes/invariants: [Development guide](development-guide.md).

## Known operational gaps (as implemented)

- No application jobs/workflows/mailables/domain events; no password reset/email verification/token routes.
- No backup/restore implementation or routes; no automatic activity/deletion snapshot writes.
- No dedicated browser E2E test suite; frontend verified by Vitest/Vue Test Utils/happy-dom + Rust HTTP tests.
- Schema-only foundation tables (Quran/matn/knowledge links/chunks/agent/AI logs) have no runtime UI/API; SQL move/pending-tree functions exist but no Rust callers.
- `SENTRY_DSN` config section exists without Sentry initialization; Redis/Reverb settings exist without enabled Cargo features.
