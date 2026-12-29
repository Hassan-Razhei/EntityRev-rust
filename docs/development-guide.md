# Development Guide

[Back to documentation index](README.md)

Practical checklists for extending the application while preserving its existing conventions and invariants. Also read `AGENTS.md` and the version-matched Laravel for Rust docs located via `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs`.

## Core invariants

1. **Entity visibility:** resource queries filter `is_visible()` (`deleted_at IS NULL`) except where a handler explicitly lists deleted rows. `show`/`edit`/`update` check visibility and return `404` for deleted rows.
2. **Soft vs hard delete:** books, manuscripts, audios, videos, authors, publishers, bookers, categories, topics, series, collections, comments, notes, versions, content nodes, reading positions have `deleted_at`; tags, shelves, and languages are hard-deleted even though their destroy handlers authorize `soft_delete_records`. Only authors expose restore/force-delete routes.
3. **Unique slugs:** create handlers generate slugs via `Model::unique_slug(...)`, checking all rows including soft-deleted ones; updates keep the existing slug.
4. **Authorization layers:** route middleware gates role groups; handlers/input structs enforce policies (`curate_metadata`, `soft_delete_records`, `save_research_notes`, `transcribe_in_studio`); comment/note policies restrict ownership; restricted content checks `can_view_restricted()`/`can_read()`.
5. **Content tree:** `content_nodes.path/depth/is_leaf` are trigger-maintained; never write `path`; direct `parent_id` updates are blocked by `trg_content_node_parent_id_guard` unless using the SQL move function/setting. Node kinds are constrained by entity type in both Rust (`StudioEntityType::allowed_node_types`) and DB CHECK constraints.
6. **Studio writes:** node saves require a held node lock; full-document saves require a document lock and base content hashes match. Milestone revisions are created only in `milestone` mode and only when the plain-text hash differs from the newest content revision. Saves compute SHA-256 through PostgreSQL, word/char counts, and reading time `ceil(words/200)`.
7. **Markers contract:** `render_node` emits heading markers with `class="structure-marker"`, `data-id`, `data-type`, `data-segment-link`, `data-content-hash`, optional `data-start-time`; full save splits on markers; the Tiptap custom heading/paragraph extensions must round-trip these attributes.
8. **JSON CSRF:** non-Inertia JSON requests must send `X-XSRF-TOKEN` from the `XSRF-TOKEN` cookie; use `studioApi.requestJson` or `useHttp.request`.
9. **Scope-sensitive hidden props:** Inertia shared `auth.user` excludes `password`/`remember_token`; cockpit rows expose raw DB columns only through allow-lists (`db_columns`) and no secrets.
10. **Schema-only tables:** `quran_*`, `matn_nodes`, `node_redirects`, `content_chunks`, `block_lineage`, `knowledge_links`, `pending_tree_operations`, `ai_usage_logs`, `agent_conversations`, `agent_conversation_messages` currently have no Rust models/handlers. Do not assume UI/API exists for them.

## Add a new library resource (pattern)

Use sibling handlers as templates:

1. Add/extend migration(s) under `database/migrations/` (new file; raw SQL DDL style or schema builder like `rust_sessions`), then run `laravel migrate` locally.
2. Add model + enums + factory (+ policy if needed) in `src/models/<name>.rs`; export from `src/models/mod.rs`; add join relations in `src/models/relations.rs` if polymorphic.
3. Add handler module `src/http/handlers/<resource>.rs` with `index`, `create`, `store`, `show`, `edit`, `update`, `destroy`:
   - `#[laravel::query]` filters (`q` with `max_length(100)`), visible filter, ordered pagination, `props!`.
   - `#[laravel::input(fills = Model)] #[validate(authorize(UserPolicy::curate_metadata))]` create struct; `Sometimes<T>` update struct; `#[validate(exists(...))]` for foreign IDs; relation IDs `#[fill(skip)]` + `#[validate(max_items(50), each(exists(...)))]`.
   - Slug via `Model::unique_slug`; redirect with `with("status", "Arabic message")`.
   - `destroy` authorizes `UserPolicy::soft_delete_records`; soft delete if table has `deleted_at`.
   - Restricted entities (if any): check `is_restricted && !user.can_view_restricted()` in `show`.
4. Register routes in `src/routes/web.rs` inside the authenticated group; place custom routes before `resource!`.
5. Add Vue pages under `resources/js/pages/<Resources>/{Index,Create,Edit,Show}.vue` matching Inertia component names; use `AppLayout`, shared `IndexTable`/pagination for resource lists or cockpit table components as appropriate; use `useForm` for submissions and `resourceUpload`/`FileUploadField` for files.
6. Register every new TS/Vue module in `resources/js/ownershipMap.ts` (`resources` domain for generic CRUD/pages, or a feature domain) and add tests under `__tests__/`.
7. Add Rust feature tests in `tests/<resource>.rs` covering auth redirect, index filters, create validation/authorization/slug/relations, show/edit/update/destroy, restriction/soft delete/bulk if applicable; add frontend page tests.
8. Run `cargo fmt`, `cargo clippy --all-targets`, `cargo test`, `npm run types:check`, `npm run check`, `npx vp test`.

## Add a studio node kind or entity rule

1. Add variant in `ContentNodeKind` (`src/models/content_node.rs`) with value/label/heading level/visual behavior; update `allowed_node_types`/`default_node_type`; update DB check constraints in a new migration if schema-enforced.
2. Add matching literal in `CONTENT_NODE_TYPES` (`resources/js/composables/studioContracts.ts`); update editor marker/menu behavior and `splitFullView` if relevant; add tests for contract, marker schema, and full save round-trip.
3. Update `src/actions/studio/editor.rs` rendering/aggregation and seed/demo data if needed.
4. Ensure full-view save marker parsing and hash checks still pass (`actions/studio/full_save.rs`, `tests/studio.rs`).

## Add/alter an API endpoint

1. Add handler in the relevant module or create a focused sub-resource module (`200`/`201` JSON or `204`, matching sibling responses; use `studio/responses.rs::lock_conflict` for `423` payloads).
2. Define typed input/query structs with validation and authorization attributes. Put `Valid<T>` last in handler arguments.
3. Register route with the narrowest middleware group; add handler-side authorization re-check for sensitive/system endpoints.
4. For JSON clients, extend `composables/studioApi.ts`/`systemApi.ts` types or contracts (`studioContracts.ts`/`useAdminCockpit.ts`) and add frontend tests.
5. Add HTTP tests asserting unauthenticated/unauthorized/invalid/happy-path and persisted side effects (see AGENTS/skills conventions).

## Add a migration

- Create a new timestamped migration under `database/migrations/`; `laravel make:migration` exists, or follow existing naming conventions. During local pre-release development before deploy you may instead edit an existing unshipped migration (see policy below).
- Raw SQL dumps use `const SQL: &str = r#"..."#;` with `pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()>` calling `tx.query(SQL).unprepared().await?`.
- Schema-builder style is allowed (see `2026_12_15_000000_create_rust_sessions_table.rs`).
- `build.rs` watches `database/migrations`; tests automatically rebuild isolated DB copies when source/migrations change (`touch src/app.rs` forces it).
- Avoid destructive migrations without explicit need; update `docs/database.md` and `docs/database-schema.md` when schema changes.
- Current pre-release schema additions live inside the existing imported migrations: series hierarchy, nullable `seriables.position`, media provenance columns, and `copy_symbol` columns/comments with full composite unique indexes (`000019`, `000020`, `000023`, `000024`, `000040`). Existing local databases need a rebuild (`laravel migrate:fresh --seed`) to pick them up.
- Migration policy: the framework has no down/rollback. After a migration has been released or applied to a shared/production database, write a new forward migration only and never edit applied migrations. Editing existing unshipped migrations is allowed only during local pre-release development before deploy, followed by `laravel migrate:fresh --seed` on local databases.

## Add a console command or schedule

- Commands: add `src/console/<name>.rs` with `#[command("namespace:name")]` async function; inject `&mut Console`, `Inject<T>`, `Section<T>`, `&Application`; return `laravel::Result<()>`/`u8`. Declare module in `src/console/mod.rs`; doc comment becomes command description.
- Schedule: add `schedule.command("...").frequency()` or `.call(async_fn)` in `#[schedule::tasks] fn schedule(...)`; verify with `laravel schedule:list`.
- If exposed in cockpit whitelist, add to `SystemCommand` parse/name/label/run in `src/actions/system/commands.rs`, update `CommandsView.vue` list/tests, and document in `docs/operations.md`.

## Change RBAC/policies

- Role helpers live in `UserRole` (`src/models/user.rs`); `UserPolicy` operations and `OPERATIONS` array must stay in sync; update `auth.user.can` mapping in `HandleInertiaRequests` and frontend navigation/gates if exposed.
- Route role strings are hard-coded in `web.rs` (`super_admin,system_auditor`; studio four roles; `super_admin`); keep policy matrix tests (`tests/rbac.rs`) and role matrix docs in sync.
- Comment/Note ownership policies use `#[policy]` with super-admin `before` override.
- Test both allowed and denied roles for new endpoints.

## Frontend change checklist

- Keep feature files in their ownership domain and update `resources/js/ownershipMap.ts` when adding/moving modules; architecture test fails on unclassified/stale entries and disallowed imports.
- Match naming patterns (`useX.ts`, `xStore.ts`, `xContracts.ts`, `PascalCase.vue`); legacy exceptions are documented in `ownershipMap.ts`.
- For new stores use `createStore` from `composables/store.ts` and module-level singleton pattern if shared across components.
- Reuse `useHttp`/`studioApi` for CSRF-safe JSON; avoid direct axios or implicit globals.
- Keep RTL Arabic UI, dark-mode classes, and keyboard shortcut handling consistent (`isEditableTarget`/`hasModifier`).
- Tests are co-located in `__tests__` and must mirror a nearby subject or be listed in `TEST_SUBJECT_OVERRIDES`.

## Naming and communication conventions

- Rust file/module names are snake_case; React/Vue components PascalCase; enum variants Rust PascalCase with serde kebab/snake as declared; stored entity types use singular snake_case (`book`, `manuscript`, `audio`, `video`, `content_node`).
- Validation messages and flash/UI copy are Arabic; code identifiers/comments in this project are mostly English, with Arabic domain labels defined in enums.
- Query filters are lenient typed query structs; request bodies are strict validated inputs.
- Redirects after form mutations use `Redirect` with flash `status`; JSON APIs return `Json`/status codes and Arabic `message` fields.

## Known limitations and intentional boundaries

- No password reset/email verification/token API routes despite schema tables.
- No application jobs/workflows/mailables/domain event dispatches; queue worker exists for framework queue/schedule support. `ExampleEvent`/`handle_example` are starter examples.
- No backup/storage routes despite `manage_backups` capability; `deletions`/`activities` are read-only views populated by seeders (no handler writes audit rows or deletion snapshots).
- File browser is confined to `storage/app`; system commands are strictly whitelisted and non-shell.
- `/stream/*` is public and path-safe; restricted entity access is enforced by reader/viewer handlers, not stream routes.
- `folder` and `file_last_modified_at` on audios/videos are import-only provenance columns (not form inputs; shown read-only in Show). Series hierarchy (`parent_id`/`kind`) is validated in handlers with self/descendant cycle rejection and a DB self-parent CHECK/FK; `seriables.position` stays `NULL` when the attach request omits it (undecided).
- Cockpit/reader/studio have full test coverage for domain behavior but no browser E2E test suite is configured; frontend checks rely on Vitest + Vue Test Utils/happy-dom and Rust HTTP feature tests.
