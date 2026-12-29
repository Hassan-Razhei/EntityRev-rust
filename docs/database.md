# Database

[Back to documentation index](README.md)

Column-level reference for every table (columns, types, defaults, constraints, indexes) is in [Database schema reference](database-schema.md). This guide explains configuration, ownership, relationships, enums, database-enforced behavior, and seeders.

## Configuration and migrations

- `src/config/database.rs` starts from `Database::from_env(env)` (reads `DB_CONNECTION`, `DATABASE_URL`, `DB_MAX_CONNECTIONS`, etc. via framework), then adds the `postgres` connection with default `postgres://postgres@127.0.0.1/laravel` and applies env overrides.
- `src/app.rs` registers migrations from `database/migrations` via `migrations!`; `build.rs` emits `cargo::rerun-if-changed=database/migrations`.
- `database/migrations/` contains 57 migrations:
  - 54 imported schema migrations (`0001_01_01_000001` through `0001_01_01_000054`) preserving PostgreSQL DDL, comments, indexes, functions, and triggers from the original schema dump.
  - `2026_12_15_000000_create_rust_sessions_table.rs` using the framework schema builder to create `rust_sessions`.
  - `2026_12_28_000000_harden_tree_paths_and_constraints.rs` rewriting category/topic ltree path triggers with subtree cascades, adding `comments`/`notes` entity-type and `users.role` checks, collection/content-node slug uniqueness, and cockpit feed/lookup indexes.
  - `2026_12_28_000100_align_cache_table_expiration_types.rs` aligning `cache`/`cache_locks.expiration` to `timestamp(6) with time zone` and indexing both expiry columns for the framework database cache store.
- The first migration enables `ltree`, `pg_trgm`, and `vector`; `tests/schema.rs` asserts extensions, all original PHP tables + `rust_sessions`, preserved triggers/functions, ltree category/topic paths, GIN/GiST/unique/feed indexes and checks, cache expiry types, pivot uniqueness, the series hierarchy/media provenance schema, and the `copy_symbol` columns, comments, and full composite unique indexes.
- Migration policy: the framework has no down/rollback. After a migration has been applied to a shared/deployed database, write a new forward migration only and never edit applied migrations. During local pre-release development before deploy, editing existing unshipped migrations applied only on local databases is allowed; rebuild local databases with `laravel migrate:fresh --seed` to pick up the changes.
- Pre-release schema additions are defined directly in the imported schema migrations: the series hierarchy, nullable `seriables.position`, and media provenance columns (`0001_01_01_000020`, `000023`, `000024`, `000040`), plus the nullable `copy_symbol` columns/comments (`رمز النسخة` / `رمز التسجيل`) and their full composite unique indexes on manuscripts/audios/videos (`000019`, `000023`, `000024`). Existing local databases created from an earlier migration snapshot need a local rebuild to pick them up.

## Table ownership overview

The schema has 53 tables in the `public` schema (including framework `migrations`); see [Database schema reference](database-schema.md) for the generated column-level list.

### Application model tables

| Model (file) | Table | Soft delete | Key relationships / notes |
| --- | --- | --- | --- |
| `Book` (`book.rs`) | `books` | Yes | Morph authors/categories/tags/bookers; optional original/translation language FKs; status `BookStatus`; file/cover paths; metadata JSON; counters/featured flags |
| `Manuscript` (`manuscript.rs`) | `manuscripts` | Yes | Optional `book_id`, `base_manuscript_id`, `composite_parent_id` FKs; language FK; `work_code` (shared by copies of the same work); `copy_symbol` (unique per `work_code` including soft-deleted rows; comment `رمز النسخة`); morph authors/categories/tags/bookers; morph-many `Version`; codicological fields + JSON records; status/completeness enums |
| `Audio` (`audio.rs`) | `audios` | Yes | Optional book/series/language FKs; self-FK `base_audio_id` (`base_audio`); `keep_priority` default 1; `event_code` (shared by recordings of the same event/session); `copy_symbol` (unique per `event_code` including soft-deleted rows; comment `رمز التسجيل`); import-only `folder`/`file_last_modified_at`; morph authors/categories/tags/bookers; media/transcription fields, file/stream/cover, waveform JSON |
| `Video` (`video.rs`) | `videos` | Yes | Optional audio/book/series/language FKs; self-FK `base_video_id` (`base_video`); `keep_priority` default 1; `event_code` (shared by recordings of the same event/session); `copy_symbol` (unique per `event_code` including soft-deleted rows; comment `رمز التسجيل`); `animated_preview_path`; import-only `folder`/`file_last_modified_at`; morph authors/categories/tags/bookers; media/transcription fields, video/audio codecs, stream/file/cover/thumbnail |
| `Author` (`author.rs`) | `authors` | Yes | Biographical authority fields + metadata; morphed by many books/manuscripts/audios/videos via `authorables` |
| `Publisher` (`publisher.rs`) | `publishers` | Yes | Publishing house fields; has many `Version`s |
| `Booker` (`booker.rs`) | `bookers` | Yes | `BookerType` (person/organization/committee/academy); morphed by many content entities via `bookables` |
| `Category` (`category.rs`) | `categories` | Yes | Self-parent tree (`parent_id` cascade); `path` ltree + `depth` trigger-maintained; morph-many content entities via `categorizables`; `order_index`, icon/color |
| `Topic` (`topic.rs`) | `topics` | Yes | Self-parent tree (`parent_id` cascade); belongs-to-many `Book` via `book_topic` |
| `Series` (`series.rs`) | `series` | Yes | Self-parent tree (`parent_id` cascade, self-parent CHECK, `parent`/`children`); optional `kind`; optional author FK; morph-many content entities via `seriables` (`position`, nullable where `NULL` = undecided); `items_count`, `order_column` |
| `Collection` (`collection.rs`) | `collections` | Yes | Optional owner FK `user_id` (cascade); `is_public`; morph-many content entities via `collectables` (`order_column`, `added_at`); `items_count` |
| `Tag` (`tag.rs`) | `tags` | No | `name`, `slug` unique, `type` (`tag_type` on model, default `general`); morph-many via `taggables`; hard delete |
| `Language` (`language.rs`) | `languages` | No | `code` unique, Arabic/native names, `direction` rtl/ltr, `is_active`; created_at only; hard delete |
| `Shelf` (`shelf.rs`) | `shelves` | No | Name/slug/library/hall/cabinet/shelf number/description; has many `Version`s; hard delete |
| `Version` (`version.rs`) | `versions` | Yes | Polymorphic `versionable_type/id` (book/manuscript/audio/video); optional publisher/language/shelf FKs; edition data, file/cover, format/size/checksum, ISBN, pages/volumes, `OcrStatus`; partial unique default version per entity |
| `ContentNode` (`content_node.rs`) | `content_nodes` | Yes | Polymorphic entity tree `(entity_type, entity_id)`; `parent_id` deferred self-FK; `path` ltree/depth/is_leaf trigger-maintained; `type` check per entity; content HTML/JSON/text, hash, stats, metadata, transcription status, last editor FK |
| `NodeRevision` (`node_revision.rs`) | `node_revisions` | No | Snapshot per content node; unique `(node_id, version_number)`; version assigned by trigger; content revisions filter `node_type = 'content_node'` or empty legacy value |
| `StudioLock` (`locks.rs`) | `studio_locks` | No | UNLOGGED; PK `node_id`; user/token/locked_at/expires_at |
| `DocumentLock` (`locks.rs`) | `document_locks` | No | UNLOGGED; unique `(entity_type, entity_id)`; same lease columns |
| `ReadingPosition` (`reading_position.rs`) | `reading_positions` | Yes | Unique per `(user_id, entity_type, entity_id)`; node/anchor/page, scroll offset, timestamp, progress 0..100, last_read_at |
| `Comment` (`comment.rs`) | `comments` | Yes | Polymorphic `InteractionEntity` target; optional parent FK (cascade); author FK (cascade); status enum; is_internal flag; soft delete; `CommentPolicy` |
| `Note` (`note.rs`) | `notes` | Yes | Polymorphic target + optional content node FK; highlight text/color; private default true; author FK; soft delete; `NotePolicy` |
| `Activity` (`activity.rs`) | `activities` | No | Read-only audit; user FK; polymorphic target; activity_type, batch_uuid, description, changes, ip inet, user_agent, created_at only |
| `Deletion` (`deletion.rs`) | `deletions` | No | Read-only trash snapshot; polymorphic target; user FK; reason, snapshot_data, deleted_at only |

### Join and relation tables

- `authorables` — PK `(author_id, authorable_type, authorable_id)`; `author_id` FK cascade; `authorable_type/id`, `is_primary` default true, `created_at`.
- `categorizables` — PK `(category_id, entity_type, entity_id)`; category FK cascade; `created_at`.
- `taggables` — PK `(tag_id, entity_type, entity_id)`; tag FK cascade.
- `bookables` — PK `(booker_id, bookable_type, bookable_id, role)`; `booker_id` FK cascade; `role` check `BookableRole`; `order_index`; `created_at`.
- `seriables` — PK `(series_id, entity_type, entity_id)`; series FK cascade; nullable `position` (`NULL` = undecided, no default).
- `collectables` — PK `(collection_id, entity_type, entity_id)`; collection FK cascade; `order_column`, `added_at`.
- `book_topic` — PK `(book_id, topic_id)`; both FKs cascade.

### Framework and auth tables

`users` (no soft delete; `is_active`), `password_reset_tokens`, `personal_access_tokens`, `sessions`, `rust_sessions` (string id PK, uuid user_id indexed, ip/user_agent/payload/last_activity indexed), `cache`, `cache_locks` (both store `timestamptz` expirations with expiry indexes), `jobs`, `failed_jobs`, `job_batches`, `migrations`. No password-reset or token routes are registered in `src/routes/web.rs`.

### Schema-only foundation tables

These are created by imported migrations but have no Rust model/handler in `src/`:

- `quran_surahs`, `quran_ayahs` (Quran reference tables; ayahs include normalized text/search vector/embedding columns, Juz/hizb/page constraints)
- `matn_nodes` (poetic/prose matn tree; ltree path, bayt number, meter/rhyme, commentaries JSON, etc.)
- `node_redirects`, `content_chunks` (chunk table has HNSW embedding index, tsvector GIN index, unique `(content_node_id, chunk_index)`)
- `block_lineage`, `knowledge_links` (referenced by SQL trigger/functions; `knowledge_links` has partial unique active-link index)
- `pending_tree_operations` (used by content-tree cascade/queue functions)
- `ai_usage_logs`, `agent_conversations`, `agent_conversation_messages`

They are documented in [Database schema reference](database-schema.md) but do not imply active API/UI behavior.

## Enum statuses and constraints

| Enum | Values | Where enforced |
| --- | --- | --- |
| `UserRole` | `super_admin`, `system_auditor`, `backup_operator`, `chief_editor`, `editor`, `cataloger`, `transcriber`, `academic_reviewer`, `verified_researcher`, `researcher`, `subscriber`, `guest` | Rust enum + `chk_users_role` |
| `BookStatus` | `draft`, `transcribed`, `verified`, `revised`, `curriculum`, `scholarly`, `published` | Rust enum + `chk_books_status` |
| `ManuscriptStatus` | `draft`, `typeset`, `collated`, `edited`, `published` | Rust enum + `chk_manuscripts_status` |
| `CompletenessStatus` | `complete`, `fragment`, `incomplete_beginning`, `incomplete_end`, `mutilated` | Rust enum + `chk_manuscripts_completeness` |
| `MediaStatus` | `draft`, `transcribed`, `verified`, `revised`, `curriculum`, `published` | Rust enum + `chk_audios_status`/`chk_videos_status` |
| `TranscriptionStatus` | `not_started`, `in_progress`, `reviewed`, `final` | Rust enum + `chk_audios_transcription`/`chk_videos_transcription` |
| `StudioEntityType` | `book`, `manuscript`, `audio`, `video` | Rust enum + `chk_entity_type` on content nodes; locks store string with app parsing |
| `ContentNodeKind` | `sub-book`, `volume`, `part`, `bab`, `chapter`, `folio`, `page`, `segment`, `scene` | Rust enum + `chk_content_node_type` (book: sub-book/volume/part/bab/chapter; manuscript: folio/page; audio: segment; video: segment/scene) + `chk_book_no_page_row` + `chk_no_section_row` |
| `ContentTranscriptionStatus` | `draft`, `in_progress`, `transcribed`, `verified`, `published` | Rust enum + `chk_transcription_status` |
| `BookerType` | `person`, `organization`, `committee`, `academy` | Rust enum + `chk_bookers_type` |
| `BookableRole` | `contributor`, `investigator`, `scribe`, `translator`, `reviser`, `reader`, `commentator`, `preface_writer` | Rust enum + `chk_bookables_role` |
| `CommentStatus` | `pending`, `approved`, `rejected`, `flagged` | Rust enum + `chk_comments_status` |
| `InteractionEntity` | `book`, `manuscript`, `audio`, `video`, `content_node` | Rust enum + `chk_comments_entity_type` / `chk_notes_entity_type` |
| `NoteHighlightColor` | `yellow`, `green`, `blue`, `pink`, `orange`, `purple` | Rust enum + `chk_notes_highlight_color` |
| `LanguageDirection` | `rtl`, `ltr` | Rust enum + `chk_languages_direction` |
| `OcrStatus` | `none`, `in_progress`, `completed`, `verified` | Rust enum + `chk_versions_ocr` + `chk_versions_type` |

Status values are free to be set through resource forms/patch inputs; there is no workflow transition state machine enforced beyond enum validation and handlers/filters (cockpit studio status sets/funnel logic in `actions/dashboard/stats.rs`).

## Soft/hard delete matrix

| Behavior | Models/tables |
| --- | --- |
| Soft delete (`deleted_at`) | books, manuscripts, audios, videos, authors, publishers, bookers, categories, topics, series, collections, versions, content_nodes, comments, notes, reading_positions |
| Hard delete | tags, shelves, languages (single destroy + bulk destroy), content tree rows if physically deleted (`ON DELETE` triggers/FKs) |
| Special flags | users use `is_active`; activities/deletions are append-only snapshots; `studio_locks`/`document_locks` rows deleted on release/cleanup |
| Restore route | only authors (`POST /authors/{author}/restore`) sets `deleted_at = None`; force delete only authors (`DELETE /authors/{author}/force-delete`, super admin only) |

Foreign keys in content tree/version/link tables generally use `ON DELETE SET NULL` or `CASCADE` as shown in schema reference. Bulk destroy handlers accept 1..100 IDs and authorize `soft_delete_records`, but tags/languages/shelves perform hard deletes.

## PostgreSQL functions and triggers

### Active on content/category/revision writes

| Trigger / function | Table/event | Behavior |
| --- | --- | --- |
| `trg_content_node_before_write` / `fn_content_node_before_write` | `content_nodes` BEFORE INSERT | Computes `path = parent.path || id_label` (or just id label for root), `depth`, sets `is_leaf=true`; raises FK/check errors for missing or null-path parent |
| `trg_content_node_mark_parent_non_leaf` | `content_nodes` AFTER INSERT | Sets `is_leaf=false` on parent if parent exists |
| `trg_content_node_parent_id_guard` | `content_nodes` BEFORE UPDATE OF `parent_id` | Blocks direct `parent_id` change unless `entity.tree_move_in_progress=on` |
| `trg_content_node_refresh_parent_leaf` | `content_nodes` AFTER DELETE | Recomputes old parent's `is_leaf` from remaining children |
| `trg_sync_content_node_soft_delete` / `fn_sync_content_node_soft_delete` | `content_nodes` AFTER UPDATE OF `deleted_at` when changed | Cascades soft delete/restore to descendants under `path <@ root_path` unless canceled by `entity.cascade_in_progress=on`; when >500 descendants affected, inserts `pending_tree_operations` row instead of synchronous update |
| `trg_auto_version_node_revisions` / `trg_assign_node_revision_version` | `node_revisions` BEFORE INSERT | Assigns `version_number = COALESCE(MAX(version_number),0)+1` per node when null/<=0 |
| `trg_categories_path_before` / `trg_sync_category_path` | `categories` BEFORE INSERT/UPDATE of parent_id/slug | Builds ltree `path` and `depth` from parent path + sanitized slug (`-`/`.` -> `_`); missing parent path falls back to root slug; on move/slug update cascades rewritten `path`/`depth` to the subtree |
| `trg_topics_path_before` / `trg_sync_topic_path` | `topics` BEFORE INSERT/UPDATE of parent_id/slug | Maintains `path` from the parent path + sanitized slug and rewrites descendant paths on move/slug update |
| `trg_prevent_cyclic_block_lineage` | `block_lineage` BEFORE INSERT/UPDATE | Rejects self/cyclic lineage via recursive ancestry walk |
| `trg_auto_reconcile_knowledge_links` | `block_lineage` AFTER INSERT | Updates active knowledge_links source/target anchor IDs from old to new anchor |

### Functions (callable/introspection)

- `move_content_node(p_node_id, p_new_parent_id, p_new_order default null)` — advisory-locked atomic subtree rewrite with same-entity check, cycle rejection, path/depth rewrite for subtree, order assignment, parent leaf refresh, and `entity.tree_move_in_progress` session toggle. **Currently no Rust caller found**; direct parent updates are guarded, so this function is the intended DB path.
- `fn_process_pending_tree_operations_batch(p_limit default 10)` — processes `pending_tree_operations` (`soft_delete`, `restore` descendants; `hard_delete` currently marks 0 affected) with row locking and status updates. The scheduled `studio:cleanup-locks` command runs a batch of 100 every minute alongside expired-lock cleanup.
- `cleanup_orphaned_locks()` — deletes `studio_locks` expired or whose user no longer exists; returns deleted count. Called by `studio:cleanup-locks` (document locks deleted separately in Rust).
- `fn_generate_entity_lock_key(namespace text, entity_id uuid)` — deterministic 64-bit advisory lock key.
- `get_block_provenance(entity_type, entity_id, anchor_id)` — recursive provenance walk up to depth 10.
- `normalize_arabic_text(text)` — strips Arabic diacritics/tatweel and normalizes alef/ya variants.

### Indexing strategy

- Unique indexes/constraints: slugs (books, manuscripts, audios, videos, authors, publishers, bookers, categories, topics, series, tags, shelves), collection slug partial unique when not null (`uq_collections_slug`), content node slug per entity (`uq_content_nodes_entity_slug`), ISBN, canonical URNs, serial numbers, language code/name, shelf_number, `document_locks(entity_type, entity_id)`, `reading_positions(user_id, entity_type, entity_id)`, node revision `(node_id, version_number)`, pivot PKs, join uniqueness, partial unique default version per versionable, copy-symbol uniqueness per group (`uq_manuscripts_work_copy_symbol` on `(work_code, copy_symbol)`, `uq_audios_event_copy_symbol` and `uq_videos_event_copy_symbol` on `(event_code, copy_symbol)`).
- Copy-symbol uniqueness semantics: the three composite indexes are full (non-partial) btree indexes; PostgreSQL's default `NULLS DISTINCT` allows multiple rows with `NULL` `copy_symbol` in the same group, rejects duplicate non-null symbols within the same non-null `work_code`/`event_code` (including soft-deleted rows), and allows the same symbol in different groups. Application validation skips the check when the group code is missing/blank or `copy_symbol` is `NULL`.
- Performance indexes: GIN on metadata/content JSON (`metadata`, `content_json`, codicological records, commentaries), GiST on ltree paths (`content_nodes`, `categories`, `topics`, `matn_nodes`), partial indexes for restricted rows (`is_restricted=true`) and undeleted comment/note feeds (`idx_comments_feed`, `idx_notes_feed`), content node entity/order (`idx_content_nodes_entity_order`), node revision lookup (`idx_node_revisions_lookup`), revision hash indexes, reading position/user last_read, comments entity/anchor/status/user, activity entity/type/user+batch, locked expiry indexes, cache/lock expiry indexes, content chunks HNSW/GIN.
- Query patterns in handlers/actions use these columns (e.g., `nodes_for` by `(entity_type, entity_id)` + deletion, blog/cockpit filters by status/category/deleted, stream paths outside DB).

## Seeders

`database/seeders/mod.rs` registers `#[seeder(default, without_events)] pub async fn database()` calling:

1. `users` — 14 accounts: super admin `admin@admin.com` (`password`), one `<role>@entityrev.test` per 12 roles + inactive `inactive@entityrev.test` (`password123`); matched by email so reruns do not modify existing rows.
2. `languages` — 15 languages matched by unique code (`ar`, `en`, `fr`, `de`, `es`, `it`, `tr`, `fa`, `ur`, `ku`, `he`, `ms`, `id`, `ru`, `zh`) with direction RTL/LTR.
3. `taxonomy` — 12 categories (hierarchical with slugs such as `quran-sciences`, `hadith`, `arabic-language`, `fiqh`, `history`, `sufism`), 11 topics, 5 series (hierarchical with `kind`, including `tafsir-lessons` → `tafsir-fatiha`), 15 tags; matched by slug/title.
4. `library` — authors, publishers (e.g., `risala-publishers`), books (8), manuscripts (6), audios (7), videos (6), versions (8) with realistic Arabic metadata; matched by slug/`work_code`/`event_code`. Seeded media include `keep_priority`, import provenance (`folder`/`file_last_modified_at`), video `animated_preview_path`, and base/derived pairs (`audio-tafsir-fatiha-revised`, `video-usul-tafsir-approved`).
5. `content` — calls `library` then ensures content node trees for `sahih-al-bukhari` (volume/bab/chapters), manuscript folios/pages, audio timed segments, video scenes/segments, and nodes for other books; nodes matched by entity+slug; initial `NodeRevision` created if absent; all nodes set `last_editor_id` to `editor@entityrev.test`.
6. `interactions` — 5 comments (approved/pending/flagged/reply), 5 notes (private/public + colors), 6 activities, 2 deletions; matched by stable content/entity before insert.

`tests/seeders.rs` runs `SystemCommand::DbSeed.run()` twice and asserts exact row counts remain equal and output `"تم بذر قاعدة البيانات بنجاح."`.
