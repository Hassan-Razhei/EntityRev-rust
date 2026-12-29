# Database Schema Reference

[Back to documentation index](README.md) · [Database guide](database.md)

This reference lists every table created by `database/migrations/` with its columns, defaults, constraints, and secondary indexes. It mirrors the schema present in the `entity_rust_test` database after running all migrations; the migration files under `database/migrations/` remain the source of truth.

Tables covered: **53**. Column tables are grouped by application ownership; the final group contains imported foundation tables that currently have no Rust models or handlers.

## Conventions

- All tables live in the `public` schema.
- Column defaults are shown as PostgreSQL expressions; empty means no default.
- Constraint labels: `PK` primary key, `UQ` unique, `FK` foreign key, `CK` check constraint.
- Timestamps use `timestamp with time zone` unless noted; soft-deletable tables carry `deleted_at`.

## Core content entities

### `books`

Bibliographic works; soft-deletable archive entity with editorial status.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('books_serial_number_seq'::regclass)` |
| `canonical_urn` | `character varying(255)` | YES |  |
| `title` | `character varying(500)` | NO |  |
| `subtitle` | `character varying(500)` | YES |  |
| `original_title` | `character varying(500)` | YES |  |
| `slug` | `character varying(255)` | NO |  |
| `isbn` | `character varying(20)` | YES |  |
| `author` | `character varying(255)` | YES |  |
| `author_death_hijri_year` | `integer` | YES |  |
| `volumes_count` | `integer` | NO | `1` |
| `pages_count` | `integer` | NO | `0` |
| `status` | `character varying(30)` | NO | `'draft'::character varying` |
| `is_restricted` | `boolean` | NO | `false` |
| `original_language_id` | `uuid` | YES |  |
| `translation_language_id` | `uuid` | YES |  |
| `ddc_number` | `character varying(50)` | YES |  |
| `lc_classification` | `character varying(50)` | YES |  |
| `abstract` | `text` | YES |  |
| `description` | `text` | YES |  |
| `cover_path` | `character varying(1000)` | YES |  |
| `file_path` | `character varying(1000)` | YES |  |
| `license_type` | `character varying(50)` | NO | `'public_domain'::character varying` |
| `copyright_status` | `character varying(50)` | NO | `'unknown'::character varying` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_by` | `uuid` | YES |  |
| `reviewed_by` | `uuid` | YES |  |
| `reviewed_at` | `timestamp(6) with time zone` | YES |  |
| `is_featured` | `boolean` | NO | `false` |
| `views_count` | `integer` | NO | `0` |
| `citations_count` | `integer` | NO | `0` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `books_pkey` (PK): PRIMARY KEY (id)
- `books_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `books_isbn_unique` (UQ): UNIQUE (isbn)
- `books_serial_number_unique` (UQ): UNIQUE (serial_number)
- `books_slug_unique` (UQ): UNIQUE (slug)
- `books_created_by_foreign` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `books_original_language_id_foreign` (FK): FOREIGN KEY (original_language_id) REFERENCES languages(id) ON DELETE SET NULL
- `books_reviewed_by_foreign` (FK): FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
- `books_translation_language_id_foreign` (FK): FOREIGN KEY (translation_language_id) REFERENCES languages(id) ON DELETE SET NULL
- `chk_books_status` (CK): CHECK (((status)::text = ANY (ARRAY[('draft'::character varying)::text, ('transcribed'::character varying)::text, ('verified'::character varying)::text, ('revised'::character varying)::text, ('curriculum'::character varying)::text, ('scholarly'::character varying)::text, ('published'::character varying)::text])))

**Indexes**

- `books_canonical_urn_unique`: UNIQUE INDEX books_canonical_urn_unique USING btree (canonical_urn)
- `books_isbn_unique`: UNIQUE INDEX books_isbn_unique USING btree (isbn)
- `books_serial_number_unique`: UNIQUE INDEX books_serial_number_unique USING btree (serial_number)
- `books_slug_unique`: UNIQUE INDEX books_slug_unique USING btree (slug)
- `idx_books_author_death_year`: INDEX idx_books_author_death_year USING btree (author_death_hijri_year)
- `idx_books_canonical_urn`: INDEX idx_books_canonical_urn USING btree (canonical_urn)
- `idx_books_created_at`: INDEX idx_books_created_at USING btree (created_at)
- `idx_books_is_restricted`: INDEX idx_books_is_restricted USING btree (status, id) WHERE (is_restricted = true)
- `idx_books_language_status`: INDEX idx_books_language_status USING btree (original_language_id, status)
- `idx_books_metadata_gin`: INDEX idx_books_metadata_gin USING gin (metadata)
- `idx_books_status_featured`: INDEX idx_books_status_featured USING btree (status, is_featured)

### `manuscripts`

Handwritten copies with codicological metadata; soft-deletable archive entity.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('manuscripts_serial_number_seq'::regclass)` |
| `canonical_urn` | `character varying(255)` | YES |  |
| `title` | `character varying(500)` | NO |  |
| `original_title` | `character varying(500)` | YES |  |
| `slug` | `character varying(255)` | NO |  |
| `status` | `character varying(30)` | NO | `'draft'::character varying` |
| `is_restricted` | `boolean` | NO | `false` |
| `work_code` | `character varying(50)` | YES |  |
| `copy_symbol` | `character varying(20)` | YES |  |
| `catalog_number` | `character varying(100)` | YES |  |
| `parts` | `character varying(255)` | YES |  |
| `book_id` | `uuid` | YES |  |
| `base_manuscript_id` | `uuid` | YES |  |
| `is_composite` | `boolean` | NO | `false` |
| `composite_order` | `integer` | YES |  |
| `composite_parent_id` | `uuid` | YES |  |
| `is_autograph` | `boolean` | NO | `false` |
| `completeness_status` | `character varying(50)` | NO | `'complete'::character varying` |
| `scribe` | `character varying(255)` | YES |  |
| `copy_date` | `character varying(255)` | YES |  |
| `copy_hijri_year` | `integer` | YES |  |
| `copy_gregorian_year` | `integer` | YES |  |
| `century` | `integer` | YES |  |
| `script_type` | `character varying(100)` | YES |  |
| `material_type` | `character varying(100)` | YES |  |
| `folios_count` | `integer` | YES |  |
| `pages_count` | `integer` | NO | `0` |
| `quires_count` | `integer` | YES |  |
| `lines_per_page` | `integer` | YES |  |
| `width_cm` | `numeric(5,2)` | YES |  |
| `height_cm` | `numeric(5,2)` | YES |  |
| `binding_type` | `character varying(100)` | YES |  |
| `physical_condition` | `character varying(255)` | YES |  |
| `has_tashkeel` | `boolean` | NO | `false` |
| `has_gold_illumination` | `boolean` | NO | `false` |
| `has_marginalia` | `boolean` | NO | `false` |
| `incipit` | `text` | YES |  |
| `explicit` | `text` | YES |  |
| `colophon` | `text` | YES |  |
| `inscriptions` | `text` | YES |  |
| `repository` | `character varying(255)` | YES |  |
| `shelf_mark` | `character varying(100)` | YES |  |
| `collection_name` | `character varying(255)` | YES |  |
| `country` | `character varying(100)` | YES |  |
| `city` | `character varying(100)` | YES |  |
| `iiif_manifest_url` | `character varying(1000)` | YES |  |
| `cover_path` | `character varying(1000)` | YES |  |
| `file_path` | `character varying(1000)` | YES |  |
| `images_count` | `integer` | NO | `0` |
| `codicological_records` | `jsonb` | NO | `'{}'::jsonb` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `language_id` | `uuid` | YES |  |
| `description` | `text` | YES |  |
| `notes` | `text` | YES |  |
| `created_by` | `uuid` | YES |  |
| `collated_by` | `uuid` | YES |  |
| `is_verified` | `boolean` | NO | `false` |
| `views_count` | `integer` | NO | `0` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `manuscripts_pkey` (PK): PRIMARY KEY (id)
- `manuscripts_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `manuscripts_serial_number_unique` (UQ): UNIQUE (serial_number)
- `manuscripts_slug_unique` (UQ): UNIQUE (slug)
- `manuscripts_base_manuscript_id_foreign` (FK): FOREIGN KEY (base_manuscript_id) REFERENCES manuscripts(id) ON DELETE SET NULL
- `manuscripts_book_id_foreign` (FK): FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE SET NULL
- `manuscripts_collated_by_foreign` (FK): FOREIGN KEY (collated_by) REFERENCES users(id) ON DELETE SET NULL
- `manuscripts_composite_parent_id_foreign` (FK): FOREIGN KEY (composite_parent_id) REFERENCES manuscripts(id) ON DELETE SET NULL
- `manuscripts_created_by_foreign` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `manuscripts_language_id_foreign` (FK): FOREIGN KEY (language_id) REFERENCES languages(id) ON DELETE SET NULL
- `chk_manuscripts_completeness` (CK): CHECK (((completeness_status)::text = ANY (ARRAY[('complete'::character varying)::text, ('fragment'::character varying)::text, ('incomplete_beginning'::character varying)::text, ('incomplete_end'::character varying)::text, ('mutilated'::character varying)::text])))
- `chk_manuscripts_status` (CK): CHECK (((status)::text = ANY (ARRAY[('draft'::character varying)::text, ('typeset'::character varying)::text, ('collated'::character varying)::text, ('edited'::character varying)::text, ('published'::character varying)::text])))

**Indexes**

- `idx_manuscripts_book_status`: INDEX idx_manuscripts_book_status USING btree (book_id, status)
- `idx_manuscripts_canonical_urn`: INDEX idx_manuscripts_canonical_urn USING btree (canonical_urn)
- `idx_manuscripts_catalog`: INDEX idx_manuscripts_catalog USING btree (catalog_number)
- `idx_manuscripts_century_script`: INDEX idx_manuscripts_century_script USING btree (century, script_type)
- `idx_manuscripts_codicological_gin`: INDEX idx_manuscripts_codicological_gin USING gin (codicological_records)
- `idx_manuscripts_composite`: INDEX idx_manuscripts_composite USING btree (composite_parent_id, composite_order)
- `idx_manuscripts_is_restricted`: INDEX idx_manuscripts_is_restricted USING btree (status, id) WHERE (is_restricted = true)
- `idx_manuscripts_metadata_gin`: INDEX idx_manuscripts_metadata_gin USING gin (metadata)
- `idx_manuscripts_repo_shelf`: INDEX idx_manuscripts_repo_shelf USING btree (repository, shelf_mark)
- `idx_manuscripts_year_status`: INDEX idx_manuscripts_year_status USING btree (copy_hijri_year, status)
- `manuscripts_canonical_urn_unique`: UNIQUE INDEX manuscripts_canonical_urn_unique USING btree (canonical_urn)
- `manuscripts_serial_number_unique`: UNIQUE INDEX manuscripts_serial_number_unique USING btree (serial_number)
- `manuscripts_slug_unique`: UNIQUE INDEX manuscripts_slug_unique USING btree (slug)
- `uq_manuscripts_work_copy_symbol`: UNIQUE INDEX uq_manuscripts_work_copy_symbol USING btree (work_code, copy_symbol)

### `audios`

Recorded audio with media/transcription metadata; soft-deletable archive entity.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('audios_serial_number_seq'::regclass)` |
| `canonical_urn` | `character varying(255)` | YES |  |
| `title` | `character varying(500)` | NO |  |
| `subtitle` | `character varying(500)` | YES |  |
| `slug` | `character varying(255)` | NO |  |
| `event_code` | `character varying(50)` | YES |  |
| `copy_symbol` | `character varying(20)` | YES |  |
| `status` | `character varying(30)` | NO | `'draft'::character varying` |
| `is_restricted` | `boolean` | NO | `false` |
| `content_type` | `character varying(50)` | NO | `'lecture'::character varying` |
| `speaker` | `character varying(255)` | YES |  |
| `series_id` | `uuid` | YES |  |
| `episode_number` | `integer` | YES |  |
| `event_name` | `character varying(255)` | YES |  |
| `recording_date` | `date` | YES |  |
| `recording_hijri_year` | `integer` | YES |  |
| `recording_location` | `character varying(255)` | YES |  |
| `recording_city` | `character varying(100)` | YES |  |
| `recording_country` | `character varying(100)` | YES |  |
| `duration_ms` | `bigint` | NO | `'0'::bigint` |
| `file_path` | `character varying(1000)` | YES |  |
| `cover_path` | `character varying(1000)` | YES |  |
| `stream_url` | `character varying(1000)` | YES |  |
| `external_id` | `character varying(255)` | YES |  |
| `file_size_bytes` | `bigint` | NO | `'0'::bigint` |
| `format` | `character varying(20)` | NO | `'mp3'::character varying` |
| `bitrate` | `integer` | YES |  |
| `sample_rate` | `integer` | YES |  |
| `channels` | `character varying(20)` | NO | `'mono'::character varying` |
| `file_checksum` | `character(64)` | YES |  |
| `waveform_data` | `jsonb` | YES |  |
| `transcription_status` | `character varying(30)` | NO | `'not_started'::character varying` |
| `transcriber_id` | `uuid` | YES |  |
| `transcription_completed_at` | `timestamp(6) with time zone` | YES |  |
| `segments_count` | `integer` | NO | `0` |
| `book_id` | `uuid` | YES |  |
| `language_id` | `uuid` | YES |  |
| `abstract` | `text` | YES |  |
| `description` | `text` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `license_type` | `character varying(50)` | NO | `'public_domain'::character varying` |
| `copyright_status` | `character varying(50)` | NO | `'unknown'::character varying` |
| `created_by` | `uuid` | YES |  |
| `is_featured` | `boolean` | NO | `false` |
| `views_count` | `integer` | NO | `0` |
| `plays_count` | `integer` | NO | `0` |
| `downloads_count` | `integer` | NO | `0` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `base_audio_id` | `uuid` | YES |  |
| `keep_priority` | `smallint` | NO | `1` |
| `file_last_modified_at` | `timestamp(6) with time zone` | YES |  |
| `folder` | `character varying(1000)` | YES |  |

**Constraints**

- `audios_pkey` (PK): PRIMARY KEY (id)
- `audios_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `audios_serial_number_unique` (UQ): UNIQUE (serial_number)
- `audios_slug_unique` (UQ): UNIQUE (slug)
- `audios_base_audio_id_fkey` (FK): FOREIGN KEY (base_audio_id) REFERENCES audios(id) ON DELETE SET NULL
- `audios_book_id_foreign` (FK): FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE SET NULL
- `audios_created_by_foreign` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `audios_language_id_foreign` (FK): FOREIGN KEY (language_id) REFERENCES languages(id) ON DELETE SET NULL
- `audios_series_id_foreign` (FK): FOREIGN KEY (series_id) REFERENCES series(id) ON DELETE SET NULL
- `audios_transcriber_id_foreign` (FK): FOREIGN KEY (transcriber_id) REFERENCES users(id) ON DELETE SET NULL
- `chk_audios_status` (CK): CHECK (((status)::text = ANY (ARRAY[('draft'::character varying)::text, ('transcribed'::character varying)::text, ('verified'::character varying)::text, ('revised'::character varying)::text, ('curriculum'::character varying)::text, ('published'::character varying)::text])))
- `chk_audios_transcription` (CK): CHECK (((transcription_status)::text = ANY (ARRAY[('not_started'::character varying)::text, ('in_progress'::character varying)::text, ('reviewed'::character varying)::text, ('final'::character varying)::text])))

**Indexes**

- `audios_canonical_urn_unique`: UNIQUE INDEX audios_canonical_urn_unique USING btree (canonical_urn)
- `audios_serial_number_unique`: UNIQUE INDEX audios_serial_number_unique USING btree (serial_number)
- `audios_slug_unique`: UNIQUE INDEX audios_slug_unique USING btree (slug)
- `idx_audios_base_audio_id`: INDEX idx_audios_base_audio_id USING btree (base_audio_id)
- `idx_audios_book_status`: INDEX idx_audios_book_status USING btree (book_id, status)
- `idx_audios_canonical_urn`: INDEX idx_audios_canonical_urn USING btree (canonical_urn)
- `idx_audios_content_status`: INDEX idx_audios_content_status USING btree (content_type, status)
- `idx_audios_external_id`: INDEX idx_audios_external_id USING btree (external_id)
- `idx_audios_is_restricted`: INDEX idx_audios_is_restricted USING btree (status, id) WHERE (is_restricted = true)
- `idx_audios_keep_priority`: INDEX idx_audios_keep_priority USING btree (keep_priority)
- `idx_audios_metadata_gin`: INDEX idx_audios_metadata_gin USING gin (metadata)
- `idx_audios_series_episode`: INDEX idx_audios_series_episode USING btree (series_id, episode_number)
- `idx_audios_year_status`: INDEX idx_audios_year_status USING btree (recording_hijri_year, status)
- `uq_audios_event_copy_symbol`: UNIQUE INDEX uq_audios_event_copy_symbol USING btree (event_code, copy_symbol)

### `videos`

Recorded video with media/transcription metadata; soft-deletable archive entity.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('videos_serial_number_seq'::regclass)` |
| `canonical_urn` | `character varying(255)` | YES |  |
| `title` | `character varying(500)` | NO |  |
| `subtitle` | `character varying(500)` | YES |  |
| `slug` | `character varying(255)` | NO |  |
| `event_code` | `character varying(50)` | YES |  |
| `copy_symbol` | `character varying(20)` | YES |  |
| `status` | `character varying(30)` | NO | `'draft'::character varying` |
| `is_restricted` | `boolean` | NO | `false` |
| `content_type` | `character varying(50)` | NO | `'lecture'::character varying` |
| `speaker` | `character varying(255)` | YES |  |
| `series_id` | `uuid` | YES |  |
| `season_number` | `integer` | YES |  |
| `episode_number` | `integer` | YES |  |
| `event_name` | `character varying(255)` | YES |  |
| `recording_date` | `date` | YES |  |
| `recording_hijri_year` | `integer` | YES |  |
| `recording_location` | `character varying(255)` | YES |  |
| `recording_city` | `character varying(100)` | YES |  |
| `recording_country` | `character varying(100)` | YES |  |
| `duration_ms` | `bigint` | NO | `'0'::bigint` |
| `resolution` | `character varying(20)` | YES |  |
| `width_pixels` | `integer` | YES |  |
| `height_pixels` | `integer` | YES |  |
| `frame_rate` | `numeric(5,2)` | YES |  |
| `format` | `character varying(20)` | NO | `'mp4'::character varying` |
| `video_codec` | `character varying(50)` | YES |  |
| `audio_codec` | `character varying(50)` | YES |  |
| `bitrate` | `integer` | YES |  |
| `file_size_bytes` | `bigint` | NO | `'0'::bigint` |
| `file_checksum` | `character(64)` | YES |  |
| `stream_url` | `character varying(1000)` | YES |  |
| `external_id` | `character varying(255)` | YES |  |
| `file_path` | `character varying(1000)` | YES |  |
| `cover_path` | `character varying(1000)` | YES |  |
| `thumbnail_path` | `character varying(1000)` | YES |  |
| `scenes_count` | `integer` | NO | `0` |
| `slides_count` | `integer` | NO | `0` |
| `segments_count` | `integer` | NO | `0` |
| `transcription_status` | `character varying(30)` | NO | `'not_started'::character varying` |
| `transcriber_id` | `uuid` | YES |  |
| `transcription_completed_at` | `timestamp(6) with time zone` | YES |  |
| `audio_id` | `uuid` | YES |  |
| `book_id` | `uuid` | YES |  |
| `language_id` | `uuid` | YES |  |
| `abstract` | `text` | YES |  |
| `description` | `text` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `license_type` | `character varying(50)` | NO | `'public_domain'::character varying` |
| `copyright_status` | `character varying(50)` | NO | `'unknown'::character varying` |
| `created_by` | `uuid` | YES |  |
| `is_featured` | `boolean` | NO | `false` |
| `views_count` | `integer` | NO | `0` |
| `plays_count` | `integer` | NO | `0` |
| `downloads_count` | `integer` | NO | `0` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `base_video_id` | `uuid` | YES |  |
| `keep_priority` | `smallint` | NO | `1` |
| `file_last_modified_at` | `timestamp(6) with time zone` | YES |  |
| `folder` | `character varying(1000)` | YES |  |
| `animated_preview_path` | `character varying(1000)` | YES |  |

**Constraints**

- `videos_pkey` (PK): PRIMARY KEY (id)
- `videos_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `videos_serial_number_unique` (UQ): UNIQUE (serial_number)
- `videos_slug_unique` (UQ): UNIQUE (slug)
- `videos_audio_id_foreign` (FK): FOREIGN KEY (audio_id) REFERENCES audios(id) ON DELETE SET NULL
- `videos_base_video_id_fkey` (FK): FOREIGN KEY (base_video_id) REFERENCES videos(id) ON DELETE SET NULL
- `videos_book_id_foreign` (FK): FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE SET NULL
- `videos_created_by_foreign` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `videos_language_id_foreign` (FK): FOREIGN KEY (language_id) REFERENCES languages(id) ON DELETE SET NULL
- `videos_series_id_foreign` (FK): FOREIGN KEY (series_id) REFERENCES series(id) ON DELETE SET NULL
- `videos_transcriber_id_foreign` (FK): FOREIGN KEY (transcriber_id) REFERENCES users(id) ON DELETE SET NULL
- `chk_videos_status` (CK): CHECK (((status)::text = ANY (ARRAY[('draft'::character varying)::text, ('transcribed'::character varying)::text, ('verified'::character varying)::text, ('revised'::character varying)::text, ('curriculum'::character varying)::text, ('published'::character varying)::text])))
- `chk_videos_transcription` (CK): CHECK (((transcription_status)::text = ANY (ARRAY[('not_started'::character varying)::text, ('in_progress'::character varying)::text, ('reviewed'::character varying)::text, ('final'::character varying)::text])))

**Indexes**

- `idx_videos_audio_status`: INDEX idx_videos_audio_status USING btree (audio_id, status)
- `idx_videos_base_video_id`: INDEX idx_videos_base_video_id USING btree (base_video_id)
- `idx_videos_book_status`: INDEX idx_videos_book_status USING btree (book_id, status)
- `idx_videos_canonical_urn`: INDEX idx_videos_canonical_urn USING btree (canonical_urn)
- `idx_videos_content_status`: INDEX idx_videos_content_status USING btree (content_type, status)
- `idx_videos_external_id`: INDEX idx_videos_external_id USING btree (external_id)
- `idx_videos_is_restricted`: INDEX idx_videos_is_restricted USING btree (status, id) WHERE (is_restricted = true)
- `idx_videos_keep_priority`: INDEX idx_videos_keep_priority USING btree (keep_priority)
- `idx_videos_metadata_gin`: INDEX idx_videos_metadata_gin USING gin (metadata)
- `idx_videos_series_season_ep`: INDEX idx_videos_series_season_ep USING btree (series_id, season_number, episode_number)
- `idx_videos_year_status`: INDEX idx_videos_year_status USING btree (recording_hijri_year, status)
- `uq_videos_event_copy_symbol`: UNIQUE INDEX uq_videos_event_copy_symbol USING btree (event_code, copy_symbol)
- `videos_canonical_urn_unique`: UNIQUE INDEX videos_canonical_urn_unique USING btree (canonical_urn)
- `videos_serial_number_unique`: UNIQUE INDEX videos_serial_number_unique USING btree (serial_number)
- `videos_slug_unique`: UNIQUE INDEX videos_slug_unique USING btree (slug)

## Catalog and supporting entities

### `authors`

Biographical authority records linked to content via authorables.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('authors_serial_number_seq'::regclass)` |
| `canonical_urn` | `character varying(255)` | YES |  |
| `full_name` | `character varying(500)` | NO |  |
| `famous_name` | `character varying(255)` | NO |  |
| `kunya` | `character varying(100)` | YES |  |
| `laqab` | `character varying(100)` | YES |  |
| `nisba` | `character varying(255)` | YES |  |
| `slug` | `character varying(255)` | NO |  |
| `birth_hijri_year` | `integer` | YES |  |
| `death_hijri_year` | `integer` | YES |  |
| `birth_gregorian_year` | `integer` | YES |  |
| `death_gregorian_year` | `integer` | YES |  |
| `century_hijri` | `smallint` | YES |  |
| `madhab` | `character varying(100)` | YES |  |
| `original_region` | `character varying(255)` | YES |  |
| `bio` | `text` | YES |  |
| `viaf_id` | `character varying(50)` | YES |  |
| `wikidata_id` | `character varying(50)` | YES |  |
| `is_verified` | `boolean` | NO | `false` |
| `avatar_path` | `character varying(1000)` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `is_classical` | `boolean` | NO | `true` |
| `created_by` | `uuid` | YES |  |
| `views_count` | `integer` | NO | `0` |

**Constraints**

- `authors_pkey` (PK): PRIMARY KEY (id)
- `authors_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `authors_serial_number_unique` (UQ): UNIQUE (serial_number)
- `authors_slug_unique` (UQ): UNIQUE (slug)
- `authors_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `chk_authors_century` (CK): CHECK (((century_hijri IS NULL) OR ((century_hijri >= 1) AND (century_hijri <= 15))))

**Indexes**

- `authors_canonical_urn_unique`: UNIQUE INDEX authors_canonical_urn_unique USING btree (canonical_urn)
- `authors_serial_number_unique`: UNIQUE INDEX authors_serial_number_unique USING btree (serial_number)
- `authors_slug_unique`: UNIQUE INDEX authors_slug_unique USING btree (slug)
- `idx_authors_canonical_urn`: INDEX idx_authors_canonical_urn USING btree (canonical_urn)
- `idx_authors_century`: INDEX idx_authors_century USING btree (century_hijri)
- `idx_authors_death_hijri`: INDEX idx_authors_death_hijri USING btree (death_hijri_year)
- `idx_authors_famous_name`: INDEX idx_authors_famous_name USING btree (famous_name)
- `idx_authors_madhab`: INDEX idx_authors_madhab USING btree (madhab)
- `idx_authors_metadata_gin`: INDEX idx_authors_metadata_gin USING gin (metadata)
- `idx_authors_viaf`: INDEX idx_authors_viaf USING btree (viaf_id)

### `publishers`

Publishing houses linked to versions.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('publishers_serial_number_seq'::regclass)` |
| `canonical_urn` | `character varying(255)` | YES |  |
| `name` | `character varying(255)` | NO |  |
| `slug` | `character varying(255)` | NO |  |
| `country_code` | `character varying(3)` | YES |  |
| `city` | `character varying(100)` | YES |  |
| `website_url` | `character varying(500)` | YES |  |
| `establishment_year` | `integer` | YES |  |
| `is_academic` | `boolean` | NO | `false` |
| `logo_path` | `character varying(1000)` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `address` | `text` | YES |  |
| `email` | `character varying(255)` | YES |  |
| `phone` | `character varying(50)` | YES |  |
| `created_by` | `uuid` | YES |  |

**Constraints**

- `publishers_pkey` (PK): PRIMARY KEY (id)
- `publishers_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `publishers_serial_number_unique` (UQ): UNIQUE (serial_number)
- `publishers_slug_unique` (UQ): UNIQUE (slug)
- `publishers_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL

**Indexes**

- `idx_publishers_country`: INDEX idx_publishers_country USING btree (country_code)
- `idx_publishers_metadata_gin`: INDEX idx_publishers_metadata_gin USING gin (metadata)
- `idx_publishers_slug`: INDEX idx_publishers_slug USING btree (slug)
- `publishers_canonical_urn_unique`: UNIQUE INDEX publishers_canonical_urn_unique USING btree (canonical_urn)
- `publishers_serial_number_unique`: UNIQUE INDEX publishers_serial_number_unique USING btree (serial_number)
- `publishers_slug_unique`: UNIQUE INDEX publishers_slug_unique USING btree (slug)

### `bookers`

Contributors (person/organization/committee/academy) linked via bookables.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('bookers_serial_number_seq'::regclass)` |
| `canonical_urn` | `character varying(255)` | YES |  |
| `name` | `character varying(255)` | NO |  |
| `full_name` | `character varying(500)` | YES |  |
| `slug` | `character varying(255)` | NO |  |
| `type` | `character varying(50)` | NO | `'person'::character varying` |
| `death_hijri_year` | `integer` | YES |  |
| `country` | `character varying(100)` | YES |  |
| `bio` | `text` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `era` | `character varying(100)` | YES |  |
| `city` | `character varying(100)` | YES |  |
| `created_by` | `uuid` | YES |  |

**Constraints**

- `bookers_pkey` (PK): PRIMARY KEY (id)
- `bookers_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `bookers_serial_number_unique` (UQ): UNIQUE (serial_number)
- `bookers_slug_unique` (UQ): UNIQUE (slug)
- `bookers_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `chk_bookers_type` (CK): CHECK (((type)::text = ANY (ARRAY[('person'::character varying)::text, ('organization'::character varying)::text, ('committee'::character varying)::text, ('academy'::character varying)::text])))

**Indexes**

- `bookers_canonical_urn_unique`: UNIQUE INDEX bookers_canonical_urn_unique USING btree (canonical_urn)
- `bookers_serial_number_unique`: UNIQUE INDEX bookers_serial_number_unique USING btree (serial_number)
- `bookers_slug_unique`: UNIQUE INDEX bookers_slug_unique USING btree (slug)
- `idx_bookers_metadata_gin`: INDEX idx_bookers_metadata_gin USING gin (metadata)
- `idx_bookers_slug`: INDEX idx_bookers_slug USING btree (slug)
- `idx_bookers_type`: INDEX idx_bookers_type USING btree (type)

### `categories`

Hierarchical category tree with trigger-maintained ltree path/depth.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('categories_serial_number_seq'::regclass)` |
| `name` | `character varying(255)` | NO |  |
| `slug` | `character varying(255)` | NO |  |
| `description` | `text` | YES |  |
| `parent_id` | `uuid` | YES |  |
| `depth` | `smallint` | NO | `'0'::smallint` |
| `order_index` | `integer` | NO | `0` |
| `icon` | `character varying(100)` | YES |  |
| `color` | `character varying(50)` | YES |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `path` | `ltree` | YES |  |
| `canonical_urn` | `character varying(255)` | YES |  |
| `is_active` | `boolean` | NO | `true` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_by` | `uuid` | YES |  |

**Constraints**

- `categories_pkey` (PK): PRIMARY KEY (id)
- `categories_canonical_urn_key` (UQ): UNIQUE (canonical_urn)
- `categories_serial_number_unique` (UQ): UNIQUE (serial_number)
- `categories_slug_unique` (UQ): UNIQUE (slug)
- `categories_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `categories_parent_id_foreign` (FK): FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE CASCADE

**Indexes**

- `categories_canonical_urn_key`: UNIQUE INDEX categories_canonical_urn_key USING btree (canonical_urn)
- `categories_serial_number_unique`: UNIQUE INDEX categories_serial_number_unique USING btree (serial_number)
- `categories_slug_unique`: UNIQUE INDEX categories_slug_unique USING btree (slug)
- `idx_categories_deleted_at`: INDEX idx_categories_deleted_at USING btree (deleted_at)
- `idx_categories_metadata_gin`: INDEX idx_categories_metadata_gin USING gin (metadata)
- `idx_categories_order`: INDEX idx_categories_order USING btree (parent_id, order_index)
- `idx_categories_parent`: INDEX idx_categories_parent USING btree (parent_id)
- `idx_categories_path_gist`: INDEX idx_categories_path_gist USING gist (path)

### `topics`

Hierarchical subject tree linked to books through book_topic.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('topics_serial_number_seq'::regclass)` |
| `name` | `character varying(255)` | NO |  |
| `slug` | `character varying(255)` | NO |  |
| `description` | `text` | YES |  |
| `parent_id` | `uuid` | YES |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `path` | `ltree` | YES |  |
| `canonical_urn` | `character varying(255)` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_by` | `uuid` | YES |  |

**Constraints**

- `topics_pkey` (PK): PRIMARY KEY (id)
- `topics_canonical_urn_key` (UQ): UNIQUE (canonical_urn)
- `topics_serial_number_unique` (UQ): UNIQUE (serial_number)
- `topics_slug_unique` (UQ): UNIQUE (slug)
- `topics_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `topics_parent_id_foreign` (FK): FOREIGN KEY (parent_id) REFERENCES topics(id) ON DELETE CASCADE

**Indexes**

- `idx_topics_metadata_gin`: INDEX idx_topics_metadata_gin USING gin (metadata)
- `idx_topics_parent`: INDEX idx_topics_parent USING btree (parent_id)
- `idx_topics_path_gist`: INDEX idx_topics_path_gist USING gist (path)
- `topics_canonical_urn_key`: UNIQUE INDEX topics_canonical_urn_key USING btree (canonical_urn)
- `topics_serial_number_unique`: UNIQUE INDEX topics_serial_number_unique USING btree (serial_number)
- `topics_slug_unique`: UNIQUE INDEX topics_slug_unique USING btree (slug)

### `series`

Ordered content groups linked via seriables.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('series_serial_number_seq'::regclass)` |
| `title` | `character varying(255)` | NO |  |
| `slug` | `character varying(255)` | YES |  |
| `description` | `text` | YES |  |
| `author_id` | `uuid` | YES |  |
| `items_count` | `integer` | NO | `0` |
| `order_column` | `integer` | NO | `0` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `parent_id` | `uuid` | YES |  |
| `kind` | `character varying(50)` | YES |  |
| `canonical_urn` | `character varying(255)` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_by` | `uuid` | YES |  |

**Constraints**

- `series_pkey` (PK): PRIMARY KEY (id)
- `series_canonical_urn_key` (UQ): UNIQUE (canonical_urn)
- `series_serial_number_unique` (UQ): UNIQUE (serial_number)
- `series_slug_unique` (UQ): UNIQUE (slug)
- `series_author_id_foreign` (FK): FOREIGN KEY (author_id) REFERENCES authors(id) ON DELETE SET NULL
- `series_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `series_parent_id_foreign` (FK): FOREIGN KEY (parent_id) REFERENCES series(id) ON DELETE CASCADE
- `series_no_self_parent` (CK): CHECK (((parent_id IS NULL) OR (parent_id <> id)))

**Indexes**

- `idx_series_author`: INDEX idx_series_author USING btree (author_id)
- `idx_series_metadata_gin`: INDEX idx_series_metadata_gin USING gin (metadata)
- `idx_series_parent`: INDEX idx_series_parent USING btree (parent_id)
- `idx_series_slug`: INDEX idx_series_slug USING btree (slug)
- `series_canonical_urn_key`: UNIQUE INDEX series_canonical_urn_key USING btree (canonical_urn)
- `series_serial_number_unique`: UNIQUE INDEX series_serial_number_unique USING btree (serial_number)
- `series_slug_unique`: UNIQUE INDEX series_slug_unique USING btree (slug)

### `collections`

Curated content collections linked via collectables.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('collections_serial_number_seq'::regclass)` |
| `user_id` | `uuid` | YES |  |
| `name` | `character varying(255)` | NO |  |
| `slug` | `character varying(255)` | YES |  |
| `description` | `text` | YES |  |
| `is_public` | `boolean` | NO | `false` |
| `items_count` | `integer` | NO | `0` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `canonical_urn` | `character varying(255)` | YES |  |
| `parent_id` | `uuid` | YES |  |
| `cover_path` | `character varying(1000)` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_by` | `uuid` | YES |  |

**Constraints**

- `collections_pkey` (PK): PRIMARY KEY (id)
- `collections_canonical_urn_key` (UQ): UNIQUE (canonical_urn)
- `collections_serial_number_unique` (UQ): UNIQUE (serial_number)
- `collections_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `collections_parent_id_fkey` (FK): FOREIGN KEY (parent_id) REFERENCES collections(id) ON DELETE SET NULL
- `collections_user_id_foreign` (FK): FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE

**Indexes**

- `collections_canonical_urn_key`: UNIQUE INDEX collections_canonical_urn_key USING btree (canonical_urn)
- `collections_serial_number_unique`: UNIQUE INDEX collections_serial_number_unique USING btree (serial_number)
- `idx_collections_created_by`: INDEX idx_collections_created_by USING btree (created_by)
- `idx_collections_metadata_gin`: INDEX idx_collections_metadata_gin USING gin (metadata)
- `idx_collections_parent_id`: INDEX idx_collections_parent_id USING btree (parent_id)
- `idx_collections_slug`: INDEX idx_collections_slug USING btree (slug)
- `idx_collections_user`: INDEX idx_collections_user USING btree (user_id, is_public)
- `uq_collections_slug`: UNIQUE INDEX uq_collections_slug USING btree (slug) WHERE (slug IS NOT NULL)

### `tags`

Free-form tags linked via taggables; hard-deleted.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `serial_number` | `bigint` | NO | `nextval('tags_serial_number_seq'::regclass)` |
| `name` | `character varying(255)` | NO |  |
| `slug` | `character varying(255)` | NO |  |
| `type` | `character varying(100)` | NO | `'general'::character varying` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_by` | `uuid` | YES |  |

**Constraints**

- `tags_pkey` (PK): PRIMARY KEY (id)
- `tags_serial_number_unique` (UQ): UNIQUE (serial_number)
- `tags_slug_unique` (UQ): UNIQUE (slug)
- `tags_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL

**Indexes**

- `idx_tags_metadata_gin`: INDEX idx_tags_metadata_gin USING gin (metadata)
- `idx_tags_type`: INDEX idx_tags_type USING btree (type)
- `tags_serial_number_unique`: UNIQUE INDEX tags_serial_number_unique USING btree (serial_number)
- `tags_slug_unique`: UNIQUE INDEX tags_slug_unique USING btree (slug)

### `languages`

Language reference table; hard-deleted.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `code` | `character varying(10)` | NO |  |
| `name_arabic` | `character varying(100)` | NO |  |
| `name_native` | `character varying(100)` | NO |  |
| `direction` | `character varying(3)` | NO | `'rtl'::character varying` |
| `is_active` | `boolean` | NO | `true` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `name_en` | `character varying(100)` | YES |  |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |

**Constraints**

- `languages_pkey` (PK): PRIMARY KEY (id)
- `languages_code_unique` (UQ): UNIQUE (code)
- `chk_languages_direction` (CK): CHECK (((direction)::text = ANY (ARRAY[('rtl'::character varying)::text, ('ltr'::character varying)::text])))

**Indexes**

- `idx_languages_code`: INDEX idx_languages_code USING btree (code)
- `languages_code_unique`: UNIQUE INDEX languages_code_unique USING btree (code)

### `shelves`

Physical shelf locations linked to versions; hard-deleted.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `name` | `character varying(255)` | NO |  |
| `slug` | `character varying(255)` | NO |  |
| `library_name` | `character varying(255)` | YES |  |
| `hall_name` | `character varying(100)` | YES |  |
| `cabinet_number` | `character varying(50)` | YES |  |
| `shelf_number` | `character varying(50)` | YES |  |
| `description` | `text` | YES |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `capacity` | `integer` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_by` | `uuid` | YES |  |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `shelves_pkey` (PK): PRIMARY KEY (id)
- `shelves_slug_unique` (UQ): UNIQUE (slug)
- `shelves_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL

**Indexes**

- `idx_shelves_metadata_gin`: INDEX idx_shelves_metadata_gin USING gin (metadata)
- `idx_shelves_slug`: INDEX idx_shelves_slug USING btree (slug)
- `shelves_slug_unique`: UNIQUE INDEX shelves_slug_unique USING btree (slug)

### `versions`

Stored editions linked polymorphically to content entities.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `canonical_urn` | `character varying(255)` | YES |  |
| `versionable_type` | `character varying(50)` | NO |  |
| `versionable_id` | `uuid` | NO |  |
| `title` | `character varying(500)` | YES |  |
| `edition_number` | `integer` | NO | `1` |
| `edition_hijri_year` | `integer` | YES |  |
| `edition_gregorian_year` | `integer` | YES |  |
| `is_default` | `boolean` | NO | `false` |
| `publisher_id` | `uuid` | YES |  |
| `language_id` | `uuid` | YES |  |
| `shelf_id` | `uuid` | YES |  |
| `investigator_name` | `character varying(255)` | YES |  |
| `file_path` | `character varying(1000)` | YES |  |
| `cover_path` | `character varying(1000)` | YES |  |
| `format` | `character varying(20)` | NO | `'pdf'::character varying` |
| `file_size_bytes` | `bigint` | NO | `'0'::bigint` |
| `checksum_sha256` | `character(64)` | YES |  |
| `isbn` | `character varying(20)` | YES |  |
| `pages_count` | `integer` | YES |  |
| `volumes_count` | `integer` | NO | `1` |
| `ocr_status` | `character varying(30)` | NO | `'none'::character varying` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `edition_type` | `character varying(50)` | NO | `'critical'::character varying` |
| `publication_place` | `character varying(255)` | YES |  |
| `barcode` | `character varying(100)` | YES |  |
| `call_number` | `character varying(100)` | YES |  |
| `copies_count` | `integer` | NO | `1` |
| `notes` | `text` | YES |  |
| `created_by` | `uuid` | YES |  |

**Constraints**

- `versions_pkey` (PK): PRIMARY KEY (id)
- `versions_barcode_key` (UQ): UNIQUE (barcode)
- `versions_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `versions_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `versions_language_id_foreign` (FK): FOREIGN KEY (language_id) REFERENCES languages(id) ON DELETE SET NULL
- `versions_publisher_id_foreign` (FK): FOREIGN KEY (publisher_id) REFERENCES publishers(id) ON DELETE SET NULL
- `versions_shelf_id_foreign` (FK): FOREIGN KEY (shelf_id) REFERENCES shelves(id) ON DELETE SET NULL
- `chk_versions_ocr` (CK): CHECK (((ocr_status)::text = ANY (ARRAY[('none'::character varying)::text, ('in_progress'::character varying)::text, ('completed'::character varying)::text, ('verified'::character varying)::text])))
- `chk_versions_type` (CK): CHECK (((versionable_type)::text = ANY (ARRAY[('book'::character varying)::text, ('manuscript'::character varying)::text, ('audio'::character varying)::text, ('video'::character varying)::text])))

**Indexes**

- `idx_versions_default`: INDEX idx_versions_default USING btree (versionable_id, is_default) WHERE (is_default IS TRUE)
- `idx_versions_entity`: INDEX idx_versions_entity USING btree (versionable_type, versionable_id)
- `idx_versions_isbn`: INDEX idx_versions_isbn USING btree (isbn) WHERE (isbn IS NOT NULL)
- `idx_versions_publisher`: INDEX idx_versions_publisher USING btree (publisher_id)
- `uniq_versions_default`: UNIQUE INDEX uniq_versions_default USING btree (versionable_type, versionable_id) WHERE (is_default IS TRUE)
- `versions_barcode_key`: UNIQUE INDEX versions_barcode_key USING btree (barcode)
- `versions_canonical_urn_unique`: UNIQUE INDEX versions_canonical_urn_unique USING btree (canonical_urn)

## Studio and content tree

### `content_nodes`

Per-entity content trees with trigger-maintained ltree path/depth/leaf flags.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `canonical_urn` | `character varying(255)` | YES |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `parent_id` | `uuid` | YES |  |
| `depth` | `integer` | NO | `0` |
| `is_leaf` | `boolean` | NO | `false` |
| `type` | `character varying(50)` | NO |  |
| `title` | `character varying(500)` | NO |  |
| `slug` | `character varying(255)` | NO |  |
| `order` | `integer` | NO | `0` |
| `folio_number` | `integer` | YES |  |
| `folio_side` | `character varying(5)` | YES |  |
| `page_number` | `integer` | YES |  |
| `start_ms` | `bigint` | YES |  |
| `end_ms` | `bigint` | YES |  |
| `word_count` | `integer` | NO | `0` |
| `char_count` | `integer` | NO | `0` |
| `reading_time_minutes` | `numeric(5,1)` | NO | `'0'::numeric` |
| `content_hash` | `character(64)` | YES |  |
| `content_html` | `text` | YES |  |
| `plain_text` | `text` | YES |  |
| `content_json` | `jsonb` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `transcription_status` | `character varying(30)` | NO | `'draft'::character varying` |
| `is_manually_edited` | `boolean` | NO | `false` |
| `last_editor_id` | `uuid` | YES |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `path` | `ltree` | NO |  |
| `confidence_score` | `numeric(3,2)` | YES |  |

**Constraints**

- `content_nodes_pkey` (PK): PRIMARY KEY (id)
- `content_nodes_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `content_nodes_last_editor_id_foreign` (FK): FOREIGN KEY (last_editor_id) REFERENCES users(id) ON DELETE SET NULL
- `content_nodes_parent_id_fkey` (FK): FOREIGN KEY (parent_id) REFERENCES content_nodes(id) DEFERRABLE INITIALLY DEFERRED
- `chk_book_no_page_row` (CK): CHECK ((NOT (((entity_type)::text = 'book'::text) AND ((type)::text = 'page'::text))))
- `chk_content_node_type` (CK): CHECK (((((entity_type)::text = 'book'::text) AND ((type)::text = ANY (ARRAY[('sub-book'::character varying)::text, ('volume'::character varying)::text, ('part'::character varying)::text, ('bab'::character varying)::text, ('chapter'::character varying)::text]))) OR (((entity_type)::text = 'manuscript'::text) AND ((type)::text = ANY (ARRAY[('folio'::character varying)::text, ('page'::character varying)::text]))) OR (((entity_type)::text = 'audio'::text) AND ((type)::text = 'segment'::text)) OR (((entity_type)::text = 'video'::text) AND ((type)::text = ANY (ARRAY[('segment'::character varying)::text, ('scene'::character varying)::text])))))
- `chk_content_nodes_depth_non_negative` (CK): CHECK ((depth >= 0))
- `chk_content_nodes_path_depth` (CK): CHECK ((depth = (nlevel(path) - 1)))
- `chk_entity_type` (CK): CHECK (((entity_type)::text = ANY (ARRAY[('book'::character varying)::text, ('manuscript'::character varying)::text, ('audio'::character varying)::text, ('video'::character varying)::text])))
- `chk_folio_number` (CK): CHECK (((folio_number IS NULL) OR (folio_number > 0)))
- `chk_folio_side` (CK): CHECK (((folio_side IS NULL) OR ((folio_side)::text = ANY (ARRAY[('a'::character varying)::text, ('b'::character varying)::text, ('recto'::character varying)::text, ('verso'::character varying)::text]))))
- `chk_no_section_row` (CK): CHECK (((type)::text <> ALL (ARRAY[('section'::character varying)::text, ('qism'::character varying)::text])))
- `chk_page_number` (CK): CHECK (((page_number IS NULL) OR (page_number > 0)))
- `chk_time_range` (CK): CHECK (((start_ms IS NULL) OR (end_ms IS NULL) OR (start_ms <= end_ms)))
- `chk_transcription_status` (CK): CHECK (((transcription_status)::text = ANY (ARRAY[('draft'::character varying)::text, ('in_progress'::character varying)::text, ('transcribed'::character varying)::text, ('verified'::character varying)::text, ('published'::character varying)::text])))

**Indexes**

- `content_nodes_canonical_urn_unique`: UNIQUE INDEX content_nodes_canonical_urn_unique USING btree (canonical_urn)
- `idx_content_nodes_canonical_urn`: INDEX idx_content_nodes_canonical_urn USING btree (canonical_urn)
- `idx_content_nodes_depth`: INDEX idx_content_nodes_depth USING btree (depth)
- `idx_content_nodes_entity`: INDEX idx_content_nodes_entity USING btree (entity_type, entity_id)
- `idx_content_nodes_entity_order`: INDEX idx_content_nodes_entity_order USING btree (entity_type, entity_id, "order", created_at)
- `idx_content_nodes_folio`: INDEX idx_content_nodes_folio USING btree (entity_id, folio_number, folio_side) WHERE (folio_number IS NOT NULL)
- `idx_content_nodes_hash`: INDEX idx_content_nodes_hash USING btree (content_hash)
- `idx_content_nodes_json_gin`: INDEX idx_content_nodes_json_gin USING gin (content_json)
- `idx_content_nodes_metadata_gin`: INDEX idx_content_nodes_metadata_gin USING gin (metadata)
- `idx_content_nodes_parent`: INDEX idx_content_nodes_parent USING btree (parent_id, "order")
- `idx_content_nodes_path_gist`: INDEX idx_content_nodes_path_gist USING gist (path)
- `idx_content_nodes_time`: INDEX idx_content_nodes_time USING btree (entity_id, start_ms) WHERE (start_ms IS NOT NULL)
- `idx_content_nodes_type`: INDEX idx_content_nodes_type USING btree (entity_type, type)
- `uq_content_nodes_entity_slug`: UNIQUE INDEX uq_content_nodes_entity_slug USING btree (entity_type, entity_id, slug)

### `node_revisions`

Milestone snapshots of content nodes; version numbers assigned by trigger.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `node_type` | `character varying(50)` | NO | `'content_node'::character varying` |
| `node_id` | `uuid` | NO |  |
| `version_number` | `integer` | NO |  |
| `content_hash` | `character(64)` | NO |  |
| `title` | `character varying(500)` | NO |  |
| `content_html` | `text` | YES |  |
| `content_json` | `jsonb` | YES |  |
| `plain_text` | `text` | YES |  |
| `word_count` | `integer` | NO | `0` |
| `char_count` | `integer` | NO | `0` |
| `change_summary` | `text` | YES |  |
| `reason` | `character varying(255)` | YES |  |
| `created_by` | `uuid` | YES |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `change_type` | `character varying(50)` | NO | `'edit'::character varying` |
| `patch_diff` | `jsonb` | YES |  |
| `is_minor` | `boolean` | NO | `false` |
| `is_approved` | `boolean` | NO | `true` |

**Constraints**

- `node_revisions_pkey` (PK): PRIMARY KEY (id)
- `uq_node_version` (UQ): UNIQUE (node_id, version_number)
- `node_revisions_created_by_foreign` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL

**Indexes**

- `idx_node_revisions_hash`: INDEX idx_node_revisions_hash USING btree (node_type, node_id, content_hash)
- `idx_node_revisions_lookup`: INDEX idx_node_revisions_lookup USING btree (node_type, node_id, version_number DESC)
- `idx_revisions_author`: INDEX idx_revisions_author USING btree (created_by)
- `idx_revisions_hash`: INDEX idx_revisions_hash USING btree (node_id, content_hash)
- `idx_revisions_node`: INDEX idx_revisions_node USING btree (node_id, version_number DESC)
- `uq_node_version`: UNIQUE INDEX uq_node_version USING btree (node_id, version_number)

### `studio_locks`

UNLOGGED per-node editing leases (45s TTL, 30s heartbeat).

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `node_id` | `uuid` | NO |  |
| `user_id` | `uuid` | NO |  |
| `lock_token` | `character varying(100)` | NO |  |
| `locked_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `expires_at` | `timestamp(6) with time zone` | NO |  |

**Constraints**

- `studio_locks_pkey` (PK): PRIMARY KEY (node_id)

**Indexes**

- `idx_studio_locks_expires`: INDEX idx_studio_locks_expires USING btree (expires_at)

### `document_locks`

UNLOGGED per-entity full-document editing leases.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('document_locks_id_seq'::regclass)` |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `user_id` | `uuid` | NO |  |
| `lock_token` | `character varying(100)` | NO |  |
| `locked_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `expires_at` | `timestamp(6) with time zone` | NO |  |
| `created_at` | `timestamp(6) with time zone` | YES |  |
| `updated_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `document_locks_pkey` (PK): PRIMARY KEY (id)
- `uniq_document_locks_entity` (UQ): UNIQUE (entity_type, entity_id)

**Indexes**

- `idx_document_locks_expires`: INDEX idx_document_locks_expires USING btree (expires_at)
- `uniq_document_locks_entity`: UNIQUE INDEX uniq_document_locks_entity USING btree (entity_type, entity_id)

## Polymorphic relation tables

### `authorables`

Author <-> content entity links.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `author_id` | `uuid` | NO |  |
| `authorable_type` | `character varying(50)` | NO |  |
| `authorable_id` | `uuid` | NO |  |
| `is_primary` | `boolean` | NO | `true` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `order_index` | `integer` | NO | `0` |

**Constraints**

- `authorables_pkey` (PK): PRIMARY KEY (author_id, authorable_type, authorable_id)
- `authorables_author_id_foreign` (FK): FOREIGN KEY (author_id) REFERENCES authors(id) ON DELETE CASCADE

**Indexes**

- `idx_authorables_entity`: INDEX idx_authorables_entity USING btree (authorable_type, authorable_id)

### `categorizables`

Category <-> content entity links.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `category_id` | `uuid` | NO |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `is_primary` | `boolean` | NO | `false` |

**Constraints**

- `categorizables_pkey` (PK): PRIMARY KEY (category_id, entity_type, entity_id)
- `categorizables_category_id_foreign` (FK): FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE

**Indexes**

- `idx_categorizables_entity`: INDEX idx_categorizables_entity USING btree (entity_type, entity_id)

### `taggables`

Tag <-> content entity links.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `tag_id` | `uuid` | NO |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |

**Constraints**

- `taggables_pkey` (PK): PRIMARY KEY (tag_id, entity_type, entity_id)
- `taggables_tag_id_foreign` (FK): FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE

**Indexes**

- `idx_taggables_entity`: INDEX idx_taggables_entity USING btree (entity_type, entity_id)

### `bookables`

Booker <-> content entity links with role and ordering.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `booker_id` | `uuid` | NO |  |
| `bookable_type` | `character varying(50)` | NO |  |
| `bookable_id` | `uuid` | NO |  |
| `role` | `character varying(50)` | NO |  |
| `order_index` | `integer` | NO | `0` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `notes` | `text` | YES |  |

**Constraints**

- `bookables_pkey` (PK): PRIMARY KEY (booker_id, bookable_type, bookable_id, role)
- `bookables_booker_id_foreign` (FK): FOREIGN KEY (booker_id) REFERENCES bookers(id) ON DELETE CASCADE
- `chk_bookables_role` (CK): CHECK (((role)::text = ANY (ARRAY[('contributor'::character varying)::text, ('investigator'::character varying)::text, ('scribe'::character varying)::text, ('translator'::character varying)::text, ('reviser'::character varying)::text, ('reader'::character varying)::text, ('commentator'::character varying)::text, ('preface_writer'::character varying)::text])))

**Indexes**

- `idx_bookables_entity`: INDEX idx_bookables_entity USING btree (bookable_type, bookable_id, role)

### `seriables`

Series <-> content entity links with optional position (`NULL` means undecided).

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `series_id` | `uuid` | NO |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `position` | `integer` | YES |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |

**Constraints**

- `seriables_pkey` (PK): PRIMARY KEY (series_id, entity_type, entity_id)
- `seriables_series_id_foreign` (FK): FOREIGN KEY (series_id) REFERENCES series(id) ON DELETE CASCADE

**Indexes**

- `idx_seriables_entity`: INDEX idx_seriables_entity USING btree (entity_type, entity_id)

### `collectables`

Collection <-> content entity links with order and added time.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `collection_id` | `uuid` | NO |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `order_column` | `integer` | NO | `0` |
| `added_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `notes` | `text` | YES |  |

**Constraints**

- `collectables_pkey` (PK): PRIMARY KEY (collection_id, entity_type, entity_id)
- `collectables_collection_id_foreign` (FK): FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE

**Indexes**

- `idx_collectables_entity`: INDEX idx_collectables_entity USING btree (entity_type, entity_id)

### `book_topic`

Book <-> Topic many-to-many links.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `book_id` | `uuid` | NO |  |
| `topic_id` | `uuid` | NO |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |

**Constraints**

- `book_topic_pkey` (PK): PRIMARY KEY (book_id, topic_id)
- `book_topic_book_id_foreign` (FK): FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
- `book_topic_topic_id_foreign` (FK): FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE

**Indexes**

- `idx_book_topic_topic`: INDEX idx_book_topic_topic USING btree (topic_id)

## Interactions and audit

### `comments`

Polymorphic threaded comments with moderation status and soft delete.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `anchor_id` | `character varying(100)` | YES |  |
| `user_id` | `uuid` | NO |  |
| `parent_id` | `uuid` | YES |  |
| `content` | `text` | NO |  |
| `status` | `character varying(20)` | NO | `'approved'::character varying` |
| `is_internal` | `boolean` | NO | `false` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `likes_count` | `integer` | NO | `0` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |

**Constraints**

- `comments_pkey` (PK): PRIMARY KEY (id)
- `comments_parent_id_foreign` (FK): FOREIGN KEY (parent_id) REFERENCES comments(id) ON DELETE CASCADE
- `comments_user_id_foreign` (FK): FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
- `chk_comments_entity_type` (CK): CHECK (((entity_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying, 'content_node'::character varying])::text[])))
- `chk_comments_status` (CK): CHECK (((status)::text = ANY (ARRAY[('pending'::character varying)::text, ('approved'::character varying)::text, ('rejected'::character varying)::text, ('flagged'::character varying)::text])))

**Indexes**

- `idx_comments_entity_anchor`: INDEX idx_comments_entity_anchor USING btree (entity_type, entity_id, anchor_id)
- `idx_comments_feed`: INDEX idx_comments_feed USING btree (created_at DESC, id DESC) WHERE (deleted_at IS NULL)
- `idx_comments_parent`: INDEX idx_comments_parent USING btree (parent_id)
- `idx_comments_status`: INDEX idx_comments_status USING btree (status, is_internal)
- `idx_comments_user`: INDEX idx_comments_user USING btree (user_id)

### `notes`

Private/public research notes with highlights and soft delete.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `user_id` | `uuid` | NO |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `node_id` | `uuid` | YES |  |
| `anchor_id` | `character varying(100)` | YES |  |
| `highlight_text` | `text` | YES |  |
| `highlight_color` | `character varying(30)` | NO | `'yellow'::character varying` |
| `content` | `text` | NO |  |
| `is_private` | `boolean` | NO | `true` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `title` | `character varying(500)` | YES |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |

**Constraints**

- `notes_pkey` (PK): PRIMARY KEY (id)
- `notes_node_id_foreign` (FK): FOREIGN KEY (node_id) REFERENCES content_nodes(id) ON DELETE SET NULL
- `notes_user_id_foreign` (FK): FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
- `chk_notes_entity_type` (CK): CHECK (((entity_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying, 'content_node'::character varying])::text[])))
- `chk_notes_highlight_color` (CK): CHECK (((highlight_color)::text = ANY (ARRAY[('yellow'::character varying)::text, ('green'::character varying)::text, ('blue'::character varying)::text, ('pink'::character varying)::text, ('orange'::character varying)::text, ('purple'::character varying)::text])))

**Indexes**

- `idx_notes_feed`: INDEX idx_notes_feed USING btree (created_at DESC, id DESC) WHERE (deleted_at IS NULL)
- `idx_notes_node_anchor`: INDEX idx_notes_node_anchor USING btree (node_id, anchor_id)
- `idx_notes_user_entity`: INDEX idx_notes_user_entity USING btree (user_id, entity_type, entity_id)

### `reading_positions`

One reading position per user and entity.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `user_id` | `uuid` | NO |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `node_id` | `uuid` | YES |  |
| `node_slug` | `character varying(255)` | YES |  |
| `anchor_id` | `character varying(100)` | YES |  |
| `page_number` | `integer` | YES |  |
| `scroll_offset` | `integer` | NO | `0` |
| `timestamp` | `numeric(10,3)` | YES |  |
| `progress_percentage` | `numeric(5,2)` | NO | `'0'::numeric` |
| `last_read_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `folio_number` | `integer` | YES |  |
| `folio_side` | `character varying(2)` | YES |  |
| `playback_position_ms` | `bigint` | YES |  |
| `device_info` | `character varying(255)` | YES |  |

**Constraints**

- `reading_positions_pkey` (PK): PRIMARY KEY (id)
- `uq_user_entity_reading_pos` (UQ): UNIQUE (user_id, entity_type, entity_id)
- `reading_positions_node_id_foreign` (FK): FOREIGN KEY (node_id) REFERENCES content_nodes(id) ON DELETE SET NULL
- `reading_positions_user_id_foreign` (FK): FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
- `chk_reading_positions_progress` (CK): CHECK (((progress_percentage >= 0.00) AND (progress_percentage <= 100.00)))

**Indexes**

- `idx_reading_positions_entity`: INDEX idx_reading_positions_entity USING btree (entity_type, entity_id)
- `idx_reading_positions_user`: INDEX idx_reading_positions_user USING btree (user_id, last_read_at)
- `uq_user_entity_reading_pos`: UNIQUE INDEX uq_user_entity_reading_pos USING btree (user_id, entity_type, entity_id)

### `activities`

Immutable read-only audit entries with polymorphic entity reference.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `user_id` | `uuid` | YES |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `activity_type` | `character varying(100)` | NO |  |
| `batch_uuid` | `uuid` | YES |  |
| `description` | `text` | YES |  |
| `changes` | `jsonb` | YES |  |
| `ip_address` | `inet` | YES |  |
| `user_agent` | `text` | YES |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |

**Constraints**

- `activities_pkey` (PK): PRIMARY KEY (id)
- `activities_user_id_foreign` (FK): FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL

**Indexes**

- `idx_activities_batch`: INDEX idx_activities_batch USING btree (batch_uuid) WHERE (batch_uuid IS NOT NULL)
- `idx_activities_entity`: INDEX idx_activities_entity USING btree (entity_type, entity_id)
- `idx_activities_type`: INDEX idx_activities_type USING btree (activity_type)
- `idx_activities_user`: INDEX idx_activities_user USING btree (user_id, created_at)

### `deletions`

Read-only deletion snapshots for the trash views.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `user_id` | `uuid` | YES |  |
| `reason` | `text` | YES |  |
| `snapshot_data` | `jsonb` | NO |  |
| `deleted_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |

**Constraints**

- `deletions_pkey` (PK): PRIMARY KEY (id)
- `deletions_user_id_foreign` (FK): FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL

**Indexes**

- `idx_deletions_date`: INDEX idx_deletions_date USING btree (deleted_at)
- `idx_deletions_entity`: INDEX idx_deletions_entity USING btree (entity_type, entity_id)
- `idx_deletions_user`: INDEX idx_deletions_user USING btree (user_id)

## Users, auth, and framework tables

### `users`

Application users and roles (no soft delete; uses is_active flag).

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `name` | `character varying(255)` | NO |  |
| `email` | `character varying(255)` | NO |  |
| `role` | `character varying(50)` | NO | `'guest'::character varying` |
| `is_active` | `boolean` | NO | `true` |
| `email_verified_at` | `timestamp(6) with time zone` | YES |  |
| `password` | `character varying(255)` | NO |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `last_studio_type` | `character varying(255)` | YES |  |
| `last_studio_slug` | `character varying(255)` | YES |  |
| `last_studio_child_id` | `character varying(255)` | YES |  |
| `remember_token` | `character varying(100)` | YES |  |
| `created_at` | `timestamp(6) with time zone` | YES |  |
| `updated_at` | `timestamp(6) with time zone` | YES |  |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `users_pkey` (PK): PRIMARY KEY (id)
- `users_email_unique` (UQ): UNIQUE (email)
- `chk_users_role` (CK): CHECK (((role)::text = ANY ((ARRAY['super_admin'::character varying, 'system_auditor'::character varying, 'backup_operator'::character varying, 'chief_editor'::character varying, 'editor'::character varying, 'cataloger'::character varying, 'transcriber'::character varying, 'academic_reviewer'::character varying, 'verified_researcher'::character varying, 'researcher'::character varying, 'subscriber'::character varying, 'guest'::character varying])::text[])))

**Indexes**

- `idx_users_created_at`: INDEX idx_users_created_at USING btree (created_at)
- `idx_users_metadata_gin`: INDEX idx_users_metadata_gin USING gin (metadata)
- `users_email_unique`: UNIQUE INDEX users_email_unique USING btree (email)
- `users_is_active_index`: INDEX users_is_active_index USING btree (is_active)
- `users_role_index`: INDEX users_role_index USING btree (role)

### `password_reset_tokens`

Framework password reset token table; no app routes registered.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `email` | `character varying(255)` | NO |  |
| `token` | `character varying(255)` | NO |  |
| `created_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `password_reset_tokens_pkey` (PK): PRIMARY KEY (email)

**Indexes**

### `personal_access_tokens`

Framework personal access token table; no app routes registered.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('personal_access_tokens_id_seq'::regclass)` |
| `tokenable_type` | `character varying(255)` | NO |  |
| `tokenable_id` | `bigint` | NO |  |
| `name` | `text` | NO |  |
| `token` | `character varying(64)` | NO |  |
| `abilities` | `text` | YES |  |
| `last_used_at` | `timestamp(6) with time zone` | YES |  |
| `expires_at` | `timestamp(6) with time zone` | YES |  |
| `created_at` | `timestamp(6) with time zone` | YES |  |
| `updated_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `personal_access_tokens_pkey` (PK): PRIMARY KEY (id)
- `personal_access_tokens_token_unique` (UQ): UNIQUE (token)

**Indexes**

- `personal_access_tokens_expires_at_index`: INDEX personal_access_tokens_expires_at_index USING btree (expires_at)
- `personal_access_tokens_token_unique`: UNIQUE INDEX personal_access_tokens_token_unique USING btree (token)
- `personal_access_tokens_tokenable_type_tokenable_id_index`: INDEX personal_access_tokens_tokenable_type_tokenable_id_index USING btree (tokenable_type, tokenable_id)

### `sessions`

Framework database session table.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `character varying(255)` | NO |  |
| `user_id` | `uuid` | YES |  |
| `ip_address` | `character varying(45)` | YES |  |
| `user_agent` | `text` | YES |  |
| `payload` | `text` | NO |  |
| `last_activity` | `integer` | NO |  |

**Constraints**

- `sessions_pkey` (PK): PRIMARY KEY (id)

**Indexes**

- `sessions_last_activity_index`: INDEX sessions_last_activity_index USING btree (last_activity)
- `sessions_user_id_index`: INDEX sessions_user_id_index USING btree (user_id)

### `rust_sessions`

Alternate database session table added by a Rust schema-builder migration.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `character varying(255)` | NO |  |
| `user_id` | `uuid` | YES |  |
| `ip_address` | `character varying(45)` | YES |  |
| `user_agent` | `text` | YES |  |
| `payload` | `text` | NO |  |
| `last_activity` | `timestamp(6) without time zone` | NO |  |

**Constraints**

- `rust_sessions_pkey` (PK): PRIMARY KEY (id)

**Indexes**

- `rust_sessions_last_activity_index`: INDEX rust_sessions_last_activity_index USING btree (last_activity)
- `rust_sessions_user_id_index`: INDEX rust_sessions_user_id_index USING btree (user_id)

### `cache`

Framework database cache entries.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `key` | `character varying(255)` | NO |  |
| `value` | `text` | NO |  |
| `expiration` | `timestamp(6) with time zone` | NO |  |

**Constraints**

- `cache_pkey` (PK): PRIMARY KEY (key)

**Indexes**

- `idx_cache_expiration`: INDEX idx_cache_expiration USING btree (expiration)

### `cache_locks`

Framework database cache locks.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `key` | `character varying(255)` | NO |  |
| `owner` | `character varying(255)` | NO |  |
| `expiration` | `timestamp(6) with time zone` | NO |  |

**Constraints**

- `cache_locks_pkey` (PK): PRIMARY KEY (key)

**Indexes**

- `idx_cache_locks_expiration`: INDEX idx_cache_locks_expiration USING btree (expiration)

### `jobs`

Framework database queue jobs.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('jobs_id_seq'::regclass)` |
| `queue` | `character varying(255)` | NO |  |
| `payload` | `text` | NO |  |
| `attempts` | `smallint` | NO |  |
| `reserved_at` | `integer` | YES |  |
| `available_at` | `integer` | NO |  |
| `created_at` | `integer` | NO |  |

**Constraints**

- `jobs_pkey` (PK): PRIMARY KEY (id)

**Indexes**

- `jobs_queue_index`: INDEX jobs_queue_index USING btree (queue)

### `failed_jobs`

Framework failed queue jobs.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('failed_jobs_id_seq'::regclass)` |
| `uuid` | `character varying(255)` | NO |  |
| `connection` | `text` | NO |  |
| `queue` | `text` | NO |  |
| `payload` | `text` | NO |  |
| `exception` | `text` | NO |  |
| `failed_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |

**Constraints**

- `failed_jobs_pkey` (PK): PRIMARY KEY (id)
- `failed_jobs_uuid_unique` (UQ): UNIQUE (uuid)

**Indexes**

- `failed_jobs_uuid_unique`: UNIQUE INDEX failed_jobs_uuid_unique USING btree (uuid)

### `job_batches`

Framework queue batches.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `character varying(255)` | NO |  |
| `name` | `character varying(255)` | NO |  |
| `total_jobs` | `integer` | NO |  |
| `pending_jobs` | `integer` | NO |  |
| `failed_jobs` | `integer` | NO |  |
| `failed_job_ids` | `text` | NO |  |
| `options` | `text` | YES |  |
| `cancelled_at` | `integer` | YES |  |
| `created_at` | `integer` | NO |  |
| `finished_at` | `integer` | YES |  |

**Constraints**

- `job_batches_pkey` (PK): PRIMARY KEY (id)

**Indexes**

### `migrations`

Applied migration names and batches.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `integer` | NO | `nextval('migrations_id_seq'::regclass)` |
| `migration` | `character varying(255)` | NO |  |
| `batch` | `integer` | NO |  |

**Constraints**

- `migrations_pkey` (PK): PRIMARY KEY (id)

**Indexes**

## Imported foundation tables without Rust models/handlers

### `quran_surahs`

Quran surah reference table; schema-only in this app.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `smallint` | NO |  |
| `name_arabic` | `character varying(100)` | NO |  |
| `name_english` | `character varying(100)` | NO |  |
| `revelation_type` | `character varying(20)` | NO |  |
| `ayahs_count` | `smallint` | NO |  |
| `order_index` | `smallint` | NO |  |

**Constraints**

- `quran_surahs_pkey` (PK): PRIMARY KEY (id)
- `quran_surahs_order_index_unique` (UQ): UNIQUE (order_index)
- `chk_quran_surahs_revelation` (CK): CHECK (((revelation_type)::text = ANY (ARRAY[('meccan'::character varying)::text, ('medinan'::character varying)::text])))

**Indexes**

- `quran_surahs_order_index_unique`: UNIQUE INDEX quran_surahs_order_index_unique USING btree (order_index)

### `quran_ayahs`

Quran ayah reference table with text/search/vector columns; schema-only in this app.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `integer` | NO |  |
| `uuid` | `uuid` | NO | `gen_random_uuid()` |
| `surah_id` | `smallint` | NO |  |
| `ayah_number` | `smallint` | NO |  |
| `juz` | `smallint` | NO |  |
| `hizb` | `smallint` | NO |  |
| `rub` | `smallint` | NO |  |
| `page` | `smallint` | NO |  |
| `manzil` | `smallint` | YES |  |
| `sajdah_type` | `character varying(20)` | YES |  |
| `text_uthmani` | `text` | NO |  |
| `text_imlaei` | `text` | NO |  |
| `content_json` | `jsonb` | NO |  |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `canonical_urn` | `character varying(255)` | YES | `((('urn:entity:quran:ayah:'::text || (surah_id)::text) || ':'::text) || (ayah_number)::text)` |

**Constraints**

- `quran_ayahs_pkey` (PK): PRIMARY KEY (id)
- `quran_ayahs_uuid_unique` (UQ): UNIQUE (uuid)
- `uq_surah_ayah` (UQ): UNIQUE (surah_id, ayah_number)
- `quran_ayahs_surah_id_foreign` (FK): FOREIGN KEY (surah_id) REFERENCES quran_surahs(id) ON DELETE RESTRICT
- `chk_hizb` (CK): CHECK (((hizb >= 1) AND (hizb <= 60)))
- `chk_juz` (CK): CHECK (((juz >= 1) AND (juz <= 30)))
- `chk_manzil` (CK): CHECK (((manzil IS NULL) OR ((manzil >= 1) AND (manzil <= 7))))
- `chk_page` (CK): CHECK (((page >= 1) AND (page <= 604)))
- `chk_sajdah_type` (CK): CHECK (((sajdah_type IS NULL) OR ((sajdah_type)::text = ANY (ARRAY[('recommended'::character varying)::text, ('obligatory'::character varying)::text]))))

**Indexes**

- `idx_quran_ayahs_canonical_urn`: UNIQUE INDEX idx_quran_ayahs_canonical_urn USING btree (canonical_urn)
- `idx_quran_ayahs_imlaei_trgm`: INDEX idx_quran_ayahs_imlaei_trgm USING gin (text_imlaei gin_trgm_ops)
- `idx_quran_ayahs_juz_page`: INDEX idx_quran_ayahs_juz_page USING btree (juz, page)
- `idx_quran_ayahs_surah_ayah`: INDEX idx_quran_ayahs_surah_ayah USING btree (surah_id, ayah_number)
- `idx_quran_ayahs_uuid`: INDEX idx_quran_ayahs_uuid USING btree (uuid)
- `quran_ayahs_uuid_unique`: UNIQUE INDEX quran_ayahs_uuid_unique USING btree (uuid)
- `uq_surah_ayah`: UNIQUE INDEX uq_surah_ayah USING btree (surah_id, ayah_number)

### `matn_nodes`

Matn/verse tree table; schema-only in this app.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `canonical_urn` | `character varying(255)` | YES |  |
| `matn_entity_type` | `character varying(50)` | NO |  |
| `matn_entity_id` | `uuid` | NO |  |
| `author_id` | `uuid` | YES |  |
| `parent_id` | `uuid` | YES |  |
| `type` | `character varying(50)` | NO |  |
| `matn_style` | `character varying(20)` | NO | `'prose'::character varying` |
| `bayt_number` | `integer` | YES |  |
| `meter` | `character varying(100)` | YES |  |
| `rhyme` | `character varying(50)` | YES |  |
| `title` | `character varying(500)` | YES |  |
| `order_index` | `integer` | NO | `0` |
| `content_json` | `jsonb` | NO |  |
| `plain_text` | `text` | NO |  |
| `commentaries` | `jsonb` | NO | `'[]'::jsonb` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `path` | `ltree` | YES |  |
| `created_by` | `uuid` | YES |  |
| `updated_by` | `uuid` | YES |  |

**Constraints**

- `matn_nodes_pkey` (PK): PRIMARY KEY (id)
- `matn_nodes_canonical_urn_unique` (UQ): UNIQUE (canonical_urn)
- `matn_nodes_author_id_foreign` (FK): FOREIGN KEY (author_id) REFERENCES authors(id) ON DELETE SET NULL
- `matn_nodes_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `matn_nodes_parent_id_fkey` (FK): FOREIGN KEY (parent_id) REFERENCES matn_nodes(id) DEFERRABLE INITIALLY DEFERRED
- `matn_nodes_updated_by_fkey` (FK): FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
- `chk_matn_entity_type` (CK): CHECK (((matn_entity_type)::text = ANY (ARRAY[('book'::character varying)::text, ('manuscript'::character varying)::text])))
- `chk_matn_node_type` (CK): CHECK (((type)::text = ANY (ARRAY[('sub-book'::character varying)::text, ('bab'::character varying)::text, ('fasl'::character varying)::text, ('matn_sentence'::character varying)::text, ('matn_bayt'::character varying)::text])))
- `chk_matn_style` (CK): CHECK (((matn_style)::text = ANY (ARRAY[('prose'::character varying)::text, ('verse'::character varying)::text])))

**Indexes**

- `idx_matn_nodes_author`: INDEX idx_matn_nodes_author USING btree (author_id)
- `idx_matn_nodes_bayt`: INDEX idx_matn_nodes_bayt USING btree (bayt_number)
- `idx_matn_nodes_canonical_urn`: INDEX idx_matn_nodes_canonical_urn USING btree (canonical_urn)
- `idx_matn_nodes_commentaries_gin`: INDEX idx_matn_nodes_commentaries_gin USING gin (commentaries)
- `idx_matn_nodes_entity`: INDEX idx_matn_nodes_entity USING btree (matn_entity_type, matn_entity_id)
- `idx_matn_nodes_parent_order`: INDEX idx_matn_nodes_parent_order USING btree (parent_id, order_index)
- `idx_matn_nodes_path_gist`: INDEX idx_matn_nodes_path_gist USING gist (path)
- `idx_matn_nodes_type_style`: INDEX idx_matn_nodes_type_style USING btree (type, matn_style)
- `matn_nodes_canonical_urn_unique`: UNIQUE INDEX matn_nodes_canonical_urn_unique USING btree (canonical_urn)

### `node_redirects`

Content-node redirect table; schema-only in this app.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `scheme` | `character varying(50)` | NO | `'slug'::character varying` |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `old_identifier` | `character varying(255)` | NO |  |
| `node_id` | `uuid` | NO |  |
| `http_status` | `smallint` | NO | `'301'::smallint` |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |

**Constraints**

- `node_redirects_pkey` (PK): PRIMARY KEY (id)
- `uq_node_redirects_identifier` (UQ): UNIQUE (scheme, entity_type, entity_id, old_identifier)
- `node_redirects_node_id_foreign` (FK): FOREIGN KEY (node_id) REFERENCES content_nodes(id) ON DELETE CASCADE
- `chk_node_redirects_http_status` (CK): CHECK ((http_status = ANY (ARRAY[301, 302, 308])))

**Indexes**

- `idx_node_redirects_target`: INDEX idx_node_redirects_target USING btree (node_id)
- `uq_node_redirects_identifier`: UNIQUE INDEX uq_node_redirects_identifier USING btree (scheme, entity_type, entity_id, old_identifier)

### `content_chunks`

Content chunks with tsvector/vector columns for search/RAG; schema-only in this app.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `content_node_id` | `uuid` | NO |  |
| `entity_type` | `character varying(255)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `chunk_index` | `integer` | NO |  |
| `hierarchy_path` | `text` | YES |  |
| `content` | `text` | NO |  |
| `normalized_content` | `text` | NO |  |
| `search_vector` | `tsvector` | YES |  |
| `embedding` | `vector(1536)` | YES |  |
| `estimated_tokens` | `integer` | NO | `0` |
| `embedding_model` | `character varying(100)` | YES |  |
| `content_hash` | `character varying(64)` | NO |  |
| `metadata` | `jsonb` | YES |  |
| `created_at` | `timestamp(6) with time zone` | YES |  |
| `updated_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `content_chunks_pkey` (PK): PRIMARY KEY (id)
- `content_chunks_node_chunk_unique` (UQ): UNIQUE (content_node_id, chunk_index)
- `content_chunks_content_node_id_foreign` (FK): FOREIGN KEY (content_node_id) REFERENCES content_nodes(id) ON DELETE CASCADE

**Indexes**

- `content_chunks_content_hash_index`: INDEX content_chunks_content_hash_index USING btree (content_hash)
- `content_chunks_embedding_hnsw_idx`: INDEX content_chunks_embedding_hnsw_idx USING hnsw (embedding vector_cosine_ops)
- `content_chunks_entity_type_entity_id_index`: INDEX content_chunks_entity_type_entity_id_index USING btree (entity_type, entity_id)
- `content_chunks_node_chunk_unique`: UNIQUE INDEX content_chunks_node_chunk_unique USING btree (content_node_id, chunk_index)
- `content_chunks_search_vector_gin`: INDEX content_chunks_search_vector_gin USING gin (search_vector)

### `block_lineage`

Block provenance lineage; referenced by SQL triggers/functions, no Rust model.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `character varying(100)` | NO |  |
| `old_anchor_id` | `character varying(100)` | NO |  |
| `new_anchor_id` | `character varying(100)` | YES |  |
| `action` | `character varying(30)` | NO |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |

**Constraints**

- `block_lineage_pkey` (PK): PRIMARY KEY (id)
- `uq_block_lineage_forward` (UQ): UNIQUE (entity_type, entity_id, old_anchor_id, new_anchor_id, action)

**Indexes**

- `idx_block_lineage_entity`: INDEX idx_block_lineage_entity USING btree (entity_type, entity_id)
- `idx_block_lineage_reverse`: INDEX idx_block_lineage_reverse USING btree (entity_type, entity_id, new_anchor_id) WHERE (new_anchor_id IS NOT NULL)
- `uq_block_lineage_forward`: UNIQUE INDEX uq_block_lineage_forward USING btree (entity_type, entity_id, old_anchor_id, new_anchor_id, action)

### `knowledge_links`

Polymorphic knowledge links; referenced by SQL trigger, no Rust model.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `source_urn` | `character varying(255)` | NO |  |
| `target_urn` | `character varying(255)` | NO |  |
| `source_type` | `character varying(50)` | NO |  |
| `source_id` | `character varying(100)` | NO |  |
| `source_anchor_id` | `character varying(100)` | YES |  |
| `target_type` | `character varying(50)` | NO |  |
| `target_id` | `character varying(100)` | NO |  |
| `target_anchor_id` | `character varying(100)` | YES |  |
| `relation_type` | `character varying(50)` | NO |  |
| `is_bidirectional` | `boolean` | NO | `false` |
| `weight` | `numeric(3,2)` | NO | `'1'::numeric` |
| `confidence` | `numeric(3,2)` | NO | `'1'::numeric` |
| `metadata` | `jsonb` | NO | `'{}'::jsonb` |
| `created_by` | `uuid` | YES |  |
| `verified_by` | `uuid` | YES |  |
| `verified_at` | `timestamp(6) with time zone` | YES |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `anchor_text` | `character varying(500)` | YES |  |
| `status` | `character varying(30)` | NO | `'active'::character varying` |
| `notes` | `text` | YES |  |
| `updated_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |

**Constraints**

- `knowledge_links_pkey` (PK): PRIMARY KEY (id)
- `knowledge_links_created_by_foreign` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `knowledge_links_verified_by_foreign` (FK): FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
- `chk_klinks_source_type` (CK): CHECK (((source_type)::text = ANY (ARRAY[('book'::character varying)::text, ('manuscript'::character varying)::text, ('audio'::character varying)::text, ('video'::character varying)::text, ('content_node'::character varying)::text, ('quran_ayah'::character varying)::text, ('matn_node'::character varying)::text])))
- `chk_klinks_target_type` (CK): CHECK (((target_type)::text = ANY (ARRAY[('book'::character varying)::text, ('manuscript'::character varying)::text, ('audio'::character varying)::text, ('video'::character varying)::text, ('content_node'::character varying)::text, ('quran_ayah'::character varying)::text, ('matn_node'::character varying)::text])))

**Indexes**

- `idx_klinks_relation`: INDEX idx_klinks_relation USING btree (relation_type)
- `idx_klinks_source`: INDEX idx_klinks_source USING btree (source_type, source_id, source_anchor_id)
- `idx_klinks_source_urn`: INDEX idx_klinks_source_urn USING btree (source_urn)
- `idx_klinks_target`: INDEX idx_klinks_target USING btree (target_type, target_id, target_anchor_id)
- `idx_klinks_target_urn`: INDEX idx_klinks_target_urn USING btree (target_urn)
- `uq_knowledge_link_active`: UNIQUE INDEX uq_knowledge_link_active USING btree (source_type, source_id, source_anchor_id, target_type, target_id, target_anchor_id, relation_type) NULLS NOT DISTINCT WHERE (deleted_at IS NULL)

### `pending_tree_operations`

Deferred content-tree cascade operations; processed by the scheduled `studio:cleanup-locks` command via `fn_process_pending_tree_operations_batch`.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `bigint` | NO | `nextval('pending_tree_operations_id_seq'::regclass)` |
| `entity_type` | `character varying(50)` | NO |  |
| `entity_id` | `uuid` | NO |  |
| `operation` | `character varying(30)` | NO |  |
| `deleted_at` | `timestamp(6) with time zone` | YES |  |
| `status` | `character varying(20)` | NO | `'pending'::character varying` |
| `attempts` | `integer` | NO | `0` |
| `last_error` | `text` | YES |  |
| `created_at` | `timestamp(6) with time zone` | NO | `CURRENT_TIMESTAMP` |
| `processed_at` | `timestamp(6) with time zone` | YES |  |
| `root_path` | `ltree` | NO |  |
| `payload` | `jsonb` | YES |  |
| `created_by` | `uuid` | YES |  |

**Constraints**

- `pending_tree_operations_pkey` (PK): PRIMARY KEY (id)
- `pending_tree_operations_created_by_fkey` (FK): FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
- `chk_pending_operation` (CK): CHECK (((operation)::text = ANY (ARRAY[('soft_delete'::character varying)::text, ('restore'::character varying)::text, ('hard_delete'::character varying)::text])))
- `chk_pending_status` (CK): CHECK (((status)::text = ANY (ARRAY[('pending'::character varying)::text, ('processing'::character varying)::text, ('completed'::character varying)::text, ('failed'::character varying)::text])))

**Indexes**

- `idx_pending_tree_ops`: INDEX idx_pending_tree_ops USING btree (status, created_at) WHERE ((status)::text = 'pending'::text)

### `ai_usage_logs`

AI usage accounting table; schema-only in this app.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | NO |  |
| `invocation_id` | `character varying(64)` | YES |  |
| `user_id` | `uuid` | YES |  |
| `conversation_id` | `character varying(36)` | YES |  |
| `operation` | `character varying(40)` | NO |  |
| `agent_class` | `character varying(255)` | YES |  |
| `provider` | `character varying(50)` | NO |  |
| `model` | `character varying(100)` | NO |  |
| `input_tokens` | `integer` | NO | `0` |
| `output_tokens` | `integer` | NO | `0` |
| `cache_read_tokens` | `integer` | NO | `0` |
| `reasoning_tokens` | `integer` | NO | `0` |
| `total_tokens` | `integer` | NO | `0` |
| `estimated_cost_usd` | `numeric(12,6)` | NO | `'0'::numeric` |
| `created_at` | `timestamp(6) with time zone` | YES |  |
| `updated_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `ai_usage_logs_pkey` (PK): PRIMARY KEY (id)
- `ai_usage_logs_user_id_foreign` (FK): FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL

**Indexes**

- `ai_usage_logs_conversation_id_index`: INDEX ai_usage_logs_conversation_id_index USING btree (conversation_id)
- `ai_usage_logs_invocation_id_index`: INDEX ai_usage_logs_invocation_id_index USING btree (invocation_id)
- `ai_usage_logs_model_index`: INDEX ai_usage_logs_model_index USING btree (model)
- `ai_usage_logs_operation_index`: INDEX ai_usage_logs_operation_index USING btree (operation)
- `ai_usage_logs_provider_index`: INDEX ai_usage_logs_provider_index USING btree (provider)
- `ai_usage_user_date_idx`: INDEX ai_usage_user_date_idx USING btree (user_id, created_at)

### `agent_conversations`

AI agent conversation table; schema-only in this app.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `character varying(36)` | NO |  |
| `participant_type` | `character varying(255)` | YES |  |
| `participant_id` | `uuid` | YES |  |
| `title` | `character varying(255)` | NO |  |
| `created_at` | `timestamp(6) with time zone` | YES |  |
| `updated_at` | `timestamp(6) with time zone` | YES |  |
| `entity_type` | `character varying(255)` | YES |  |
| `entity_id` | `uuid` | YES |  |
| `node_slug` | `character varying(255)` | YES |  |

**Constraints**

- `agent_conversations_pkey` (PK): PRIMARY KEY (id)

**Indexes**

- `agent_conversations_entity_type_entity_id_index`: INDEX agent_conversations_entity_type_entity_id_index USING btree (entity_type, entity_id)
- `agent_conversations_node_slug_index`: INDEX agent_conversations_node_slug_index USING btree (node_slug)
- `agent_conversations_participant_entity_idx`: INDEX agent_conversations_participant_entity_idx USING btree (participant_type, participant_id, entity_type, entity_id, updated_at)
- `participant_updated_at_index`: INDEX participant_updated_at_index USING btree (participant_type, participant_id, updated_at)

### `agent_conversation_messages`

AI agent conversation messages table; schema-only in this app.

| Column | Type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `character varying(36)` | NO |  |
| `conversation_id` | `character varying(36)` | NO |  |
| `participant_type` | `character varying(255)` | YES |  |
| `participant_id` | `uuid` | YES |  |
| `agent` | `character varying(255)` | NO |  |
| `role` | `character varying(25)` | NO |  |
| `content` | `text` | NO |  |
| `attachments` | `text` | NO |  |
| `steps` | `text` | NO |  |
| `usage` | `text` | NO |  |
| `meta` | `text` | NO |  |
| `status` | `character varying(25)` | NO |  |
| `created_at` | `timestamp(6) with time zone` | YES |  |
| `updated_at` | `timestamp(6) with time zone` | YES |  |

**Constraints**

- `agent_conversation_messages_pkey` (PK): PRIMARY KEY (id)

**Indexes**

- `agent_conversation_messages_conversation_id_index`: INDEX agent_conversation_messages_conversation_id_index USING btree (conversation_id)
- `conversation_index`: INDEX conversation_index USING btree (conversation_id, participant_type, participant_id, updated_at)
- `participant_index`: INDEX participant_index USING btree (participant_type, participant_id, agent)
