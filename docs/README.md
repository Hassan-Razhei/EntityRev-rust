# EntityRev Documentation

EntityRev is an Arabic-first (RTL) library and manuscript archive built with Laravel for Rust (`laravel-rust = "=0.3.0"`), Inertia v3, Vue 3, TypeScript, Tailwind CSS v4, and PostgreSQL.

These guides document the application as implemented in this repository. The source code, migrations, routes, and tests are the source of truth; update the matching guide when behavior, schema, routes, configuration, or frontend modules change.

## Documentation map

### Guides

| Guide | What it covers |
| --- | --- |
| [Getting started](getting-started.md) | Requirements, environment, PostgreSQL setup, migrations, seeded dataset and accounts, dev processes, scheduler, commands, troubleshooting |
| [Architecture](architecture.md) | Runtime stack, boot sequence, middleware/request lifecycle, directory responsibilities, domain flows, background work, and cross-cutting boundaries |
| [Database](database.md) | Table ownership, relationships, enum statuses and enforcement, soft/hard delete matrix, PostgreSQL functions/triggers, index strategy, and seeders |
| [Routes](routes.md) | Complete route table groups, middleware chain, route ordering, and handler/policy mapping |
| [Access control](access-control.md) | Authentication, twelve roles, full capability matrix, `UserPolicy` operations and enforcement status, comment/note policies, restricted content, system guards |
| [Library and catalog](library-and-catalog.md) | Resource behavior, taxonomy/hierarchy rules, attachments, comments/notes, global search, uploads, audit views, and known boundaries |
| [Studio](studio.md) | Content tree, node kinds, studio page/save APIs, concurrency hashes, revisions/restore, lock leases, segments, book-children API, uploads, editor workflow, error codes |
| [Reader and media](reader-and-media.md) | Reader routes/props/access, in-entity search algorithm, reading positions, manuscript viewer/Manuscripter, media streaming path resolution, player behavior |
| [Frontend](frontend.md) | Inertia/Vue architecture, ownership domains and import rules, types, styling/RTL, page inventory, build/SSR setup |
| [Operations](operations.md) | Console commands and schedule, queues/events status, cockpit system tools, full configuration reference, storage, logging/telemetry, production runbook, CI |
| [Testing](testing.md) | Isolated test database behavior, backend test inventory and patterns, frontend/architecture tests, fixtures/fakes, static checks, CI pipeline |

### Deep reference and contributor guides

| Guide | What it covers |
| --- | --- |
| [HTTP handler reference](handler-reference.md) | Field-level request validation, query params, filters, pagination, loaded relations, authorization, side effects, flash messages, JSON responses for every handler |
| [Database schema reference](database-schema.md) | Generated column-level reference for all 53 tables: columns, types, nullability, defaults, primary/unique/foreign/check constraints, and indexes |
| [Frontend reference](frontend-reference.md) | Page prop contracts, every composable/store API, Tiptap extension/command surface, player/reader/manuscripter/cockpit behavior, test coverage map |
| [Code map](code-map.md) | Annotated file-by-file navigation map for root, backend, database, frontend, and test files |
| [Development guide](development-guide.md) | Invariants/checklists for adding resources, studio node kinds, APIs, migrations, commands/schedules, RBAC changes, frontend modules, and known limitations |

## Quick reference

| Item | Location |
| --- | --- |
| Backend entry point | `src/main.rs` -> `src/app.rs` |
| Web routes | `src/routes/web.rs` |
| Request handlers | `src/http/handlers/` |
| Models, factories, policies | `src/models/` |
| Domain actions | `src/actions/` |
| Database migrations | `database/migrations/` |
| Seeders | `database/seeders/` |
| Frontend entry | `resources/js/app.ts` |
| Inertia root template | `resources/views/app.html` |
| Frontend pages | `resources/js/pages/` |
| Backend tests | `tests/` |
| Frontend tests | `resources/js/**/__tests__/` |
| CI workflow | `.github/workflows/rust-ci.yml` |
| Project conventions | `../AGENTS.md` |

Local development uses `npm run dev`; health checks use `GET /up`; the default server address is `http://127.0.0.1:8000`; test database name must be `entity_rust_test`.

## Related references

- [Project README](../README.md) — short overview and quick start.
- [AGENTS.md](../AGENTS.md) — contributor and coding-agent conventions, commands, and skill locations.
- Laravel for Rust online documentation: <https://laravel.com/rust/docs>. The installed crate bundles version-matched Markdown docs; locate them with `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs` and start at `<docs>/documentation.md`.
