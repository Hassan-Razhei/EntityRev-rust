# EntityRev

EntityRev is an Arabic-first (RTL) library and manuscript archive built with [Laravel for Rust](https://laravel.com/rust/docs). The backend is a Rust application pinned to `laravel-rust 0.3.0`; the frontend is an Inertia v3 single-page app using Vue 3, TypeScript, and Tailwind CSS v4.

The application covers library catalogs for books, manuscripts, audio, and video, a studio editor with revisions and locks, a public reader with media streaming, search, and a role-based admin dashboard.

## Documentation

Full project documentation lives in [docs/](docs/README.md):

- [Getting started](docs/getting-started.md) — setup, PostgreSQL, seed accounts, running the app, scheduler, and common commands.
- [Architecture](docs/architecture.md) — runtime stack, boot sequence, request lifecycle, and domain map.
- [Database](docs/database.md) — tables, models, relationships, triggers/functions, and seeders.
- [Routes](docs/routes.md) — registered routes and middleware groups.
- [Access control](docs/access-control.md) — auth flow, roles, capability matrix, and policies.
- [Library and catalog](docs/library-and-catalog.md) — catalog resources, taxonomy, comments/notes, search, and uploads.
- [Studio](docs/studio.md) — content nodes, saves, revisions, locks, segments, and editor workflow.
- [Reader and media](docs/reader-and-media.md) — reader, manuscript viewer, reading positions, and media streaming/player.
- [Frontend](docs/frontend.md) — Inertia/Vue layout, ownership map, composables, and components.
- [Operations](docs/operations.md) — commands, schedule, cockpit tools, configuration, telemetry, CI, and production build.
- [Testing](docs/testing.md) — backend test database, full test inventory, frontend tests, CI, and verification commands.
- [HTTP handler reference](docs/handler-reference.md) — field-level validation, query params, authorization, side effects, and response shapes for every handler.
- [Database schema reference](docs/database-schema.md) — column-level reference for all 53 tables, constraints, and indexes.
- [Frontend reference](docs/frontend-reference.md) — page props, composables/stores, editor/player/reader/manuscripter/cockpit behavior, and frontend test map.
- [Code map](docs/code-map.md) — annotated file-by-file navigation map.
- [Development guide](docs/development-guide.md) — invariants, extension checklists, and known limitations.

## Tech stack

- **Backend:** Rust (edition 2024, minimum Rust 1.99) with `laravel-rust = "=0.3.0"`.
- **Frontend:** Inertia v3, Vue 3, TypeScript, Tailwind CSS v4, built with Vite Plus (`vp`).
- **Database:** PostgreSQL with the `ltree`, `pg_trgm`, and `vector` (pgvector) extensions.
- **Local defaults:** sessions, cache, and queues use PostgreSQL; mail, SMS, and broadcasting use log/discard drivers. Optional integrations are listed in `.env.example`.

## Requirements

- Rust 1.99 or newer and Cargo
- Node.js `^22.18.0 || ^24.11.0 || >=26.0.0` and npm
- PostgreSQL with `ltree`, `pg_trgm`, and `vector` (pgvector) available
- The `laravel` CLI (optional). Without it, run the same commands through Cargo, for example `cargo run -- route:list`.

## Local setup

1. Install frontend dependencies:

    ```sh
    npm install
    ```

2. Configure the environment:

    ```sh
    cp .env.example .env
    laravel key:generate
    ```

    `key:generate` creates `.env` from `.env.example` if it is missing and writes `APP_KEY`. Update `APP_URL` and `DATABASE_URL` in `.env` to match your local server and PostgreSQL instance. `.env.example` defaults to `postgres://postgres@127.0.0.1/laravel`.

3. Prepare PostgreSQL:

    - Ensure the database and role in `DATABASE_URL` can connect. `laravel migrate` offers to create a missing database when the role has permission.
    - The first migration creates the `ltree`, `pg_trgm`, and `vector` extensions. The database role must be allowed to create them (or install them beforehand).
    - For tests, `.env.testing` connects to the `entity_rust_test` database as `entity_adapter` with password `entity_adapter`. Create that role and database, or point `.env.testing` at another database named exactly `entity_rust_test`. The test role needs permission to create databases because each test runs in a numbered copy of the test database. For example:

        ```sql
        CREATE ROLE entity_adapter LOGIN PASSWORD 'entity_adapter' CREATEDB;
        CREATE DATABASE entity_rust_test OWNER entity_adapter;
        -- Run as a PostgreSQL superuser; local test role only (the vector extension is not trusted).
        ALTER ROLE entity_adapter SUPERUSER;
        ```

        The role must be able to create the extensions in the test database; using a local test role with sufficient privileges is the simplest setup. CI's `pgvector/pgvector:pg17` service user is already a superuser.

4. Run migrations and seed the development dataset:

    ```sh
    laravel migrate
    laravel db:seed
    ```

    To rebuild a local database from scratch and seed it in one step:

    ```sh
    laravel migrate:fresh --seed
    ```

    `migrate:fresh` drops every table in the configured database. The seeders match rows by stable keys, so running `laravel db:seed` again adds nothing new.

5. Start the development processes:

    ```sh
    npm run dev
    ```

    This runs three processes concurrently:

    - **server:** `cargo run`, rebuilding and restarting when `src/`, `database/migrations/`, `Cargo.toml`, `Cargo.lock`, or `.env` change (plus its configured schema path)
    - **queue:** `cargo run --quiet -- queue:work` with the same watcher
    - **vite:** `vp dev` for frontend hot reloading

    The server listens on `http://127.0.0.1:8000` by default. Override it with `SERVER_HOST` / `SERVER_PORT` in `.env` or `laravel serve --host <ADDRESS> --port <PORT>`. Keep `APP_URL` aligned with the URL you open. The root path redirects to `/login`, and `/up` is the health endpoint.

    To run a single process, use `npm run dev:server`, `npm run dev:queue`, or `npm run dev:vite`.

The scheduler is not part of `npm run dev`. Run it in a separate terminal when working on scheduled tasks:

```sh
laravel schedule:work
```

The schedule in `src/console/mod.rs` runs `inspire` hourly and `studio:cleanup-locks` every minute. Use `laravel schedule:list` to inspect scheduled tasks.

## Seeded development accounts

`laravel db:seed` creates these local development accounts:

| Email | Password | Role / notes |
| --- | --- | --- |
| `admin@admin.com` | `password` | `super_admin` |
| `<role>@entityrev.test` | `password123` | One account per `UserRole` value; for example `editor@entityrev.test`, `chief_editor@entityrev.test`, `cataloger@entityrev.test`, `transcriber@entityrev.test`, `system_auditor@entityrev.test`, `researcher@entityrev.test`, `guest@entityrev.test` |
| `inactive@entityrev.test` | `password123` | Inactive (`guest`) account for testing access restrictions |

## Testing and checks

Run the Rust checks from the project root:

```sh
cargo test
cargo test <filter>
cargo clippy --all-targets
cargo fmt --check
```

The HTTP feature tests require the test database described above. `src/testing.rs` rejects any `DATABASE_URL` whose database name is not `entity_rust_test`. It uses `.env.testing` when present, enables `refresh_database()`, and overrides test-only settings such as in-memory sessions/cache, the sync queue, and disabled telemetry. Each test runs in a rolled-back transaction against an isolated numbered copy of the test database. Copies are cached between runs; when you change migrations or application code they rebuild automatically, or run `touch src/app.rs && cargo test` to force a rebuild.

Run the frontend checks:

```sh
npm run types:check   # vue-tsc --noEmit
npm run check         # Vite Plus format, lint, and type checks
npm run check:fix     # apply automatic fixes
npx vp test           # Vitest frontend tests
npm run build         # production client build
npm run build:ssr     # production client + SSR build
```

Frontend tests live next to the modules they cover under `resources/js/**/__tests__/**/*.test.ts` and are run by the Vitest bundled with Vite Plus. `npm run ssr` starts the built SSR server (`node bootstrap/ssr/app.js`) when SSR is enabled.

## Project layout

| Path | Purpose |
| --- | --- |
| `src/app.rs` | Application bootstrap: migrations, auth, routes, middleware, health check |
| `src/routes/web.rs` | Web routes, including public media streaming and reader routes |
| `src/http/handlers/` | Resource and sub-resource request handlers |
| `src/http/middleware/` | Authentication/role middleware and Inertia shared props |
| `src/models/` | Models, factories, and policies |
| `src/actions/` | Reusable domain actions grouped by domain (`dashboard`, `studio`, `system`, ...) |
| `src/config/` | Application configuration sections |
| `src/console/` | Custom console commands and the schedule |
| `src/events/`, `src/listeners/` | Events and listeners |
| `database/migrations/` | Forward migrations, including PostgreSQL functions and triggers |
| `database/seeders/` | Development dataset seeders |
| `resources/js/pages/` | Inertia Vue page components |
| `resources/js/components/`, `layouts/`, `composables/` | Reusable frontend code |
| `resources/views/app.html` | Root Inertia HTML template (`lang="ar" dir="rtl"`) |
| `resources/css/app.css` | Tailwind CSS v4 entry point |
| `tests/` | Rust HTTP feature tests |
| `src/testing.rs` | Test application configuration and database guard |

Uploaded media is stored under `storage/app/public` by default; override this with `MEDIA_ROOT`.

## Development conventions and documentation

- Read `AGENTS.md` before contributing; it lists project conventions, commands, and the skills under `.agents/skills/`.
- The installed `laravel-rust` version bundles docs for the exact framework version. Print their path with:

    ```sh
    node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs
    ```

    Then start at `<docs>/documentation.md`. Online documentation is at <https://laravel.com/rust/docs>.
- Use `laravel list` to see every available console command and `laravel route:list` to inspect registered routes.

## Production build

Build the frontend assets and run the optimized binary:

```sh
npm run build
cargo run --release
```

Set `APP_ENV=production` and `APP_DEBUG=false`, run migrations with `cargo run --release -- migrate --force`, and keep the queue worker and scheduler (`schedule:run` via cron) running. For SSR, set `INERTIA_SSR=true`, run `npm run build:ssr`, and run `node bootstrap/ssr/app.js` alongside the server.

## License

EntityRev is based on Laravel for Rust and is licensed under the MIT License. See `LICENSE.md`.
