use laravel::db;
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_postgresql_extensions_are_installed(app: Application) -> laravel::Result<()> {
    let extensions =
        db::query!("SELECT extname FROM pg_extension WHERE extname IN ('ltree', 'pg_trgm', 'vector') ORDER BY extname")
            .select()
            .await?;

    let names: Vec<String> = extensions
        .iter()
        .map(|row| row.try_get("extname"))
        .collect::<laravel::Result<_>>()?;

    assert_eq!(names, ["ltree", "pg_trgm", "vector"]);
    app.assert_database_count("rust_sessions", 0).await;

    Ok(())
}

#[laravel::test]
async fn every_php_table_and_the_rust_sessions_table_exist(_app: Application) -> laravel::Result<()> {
    let tables = db::query!(
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or_default();

    assert!(tables >= 53, "expected at least 53 tables, found {tables}");

    Ok(())
}

#[laravel::test]
async fn the_php_triggers_are_preserved(_app: Application) -> laravel::Result<()> {
    let triggers = db::query!(
        "SELECT COUNT(*) FROM pg_trigger t
         JOIN pg_class c ON c.oid = t.tgrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE NOT t.tgisinternal AND n.nspname = 'public'"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or_default();

    assert_eq!(triggers, 10);

    Ok(())
}

#[laravel::test]
async fn the_content_tree_functions_are_preserved(_app: Application) -> laravel::Result<()> {
    let names = [
        "move_content_node",
        "normalize_arabic_text",
        "fn_generate_entity_lock_key",
        "trg_sync_category_path",
        "trg_sync_topic_path",
    ];

    for name in names {
        let found = db::query!(
            "SELECT COUNT(*) FROM pg_proc p
             JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.proname = {name}"
        )
        .scalar::<i64>()
        .await?
        .unwrap_or_default();

        assert_eq!(found, 1, "expected function `{name}` to exist");
    }

    Ok(())
}

#[laravel::test]
async fn category_paths_use_ltree(_app: Application) -> laravel::Result<()> {
    let data_type = db::query!(
        "SELECT udt_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'categories' AND column_name = 'path'"
    )
    .scalar::<String>()
    .await?;

    assert_eq!(data_type.as_deref(), Some("ltree"));

    Ok(())
}

#[laravel::test]
async fn the_users_metadata_index_is_a_gin_index(_app: Application) -> laravel::Result<()> {
    assert_index_definition("idx_users_metadata_gin", "USING gin").await
}

#[laravel::test]
async fn the_category_path_index_is_a_gist_index(_app: Application) -> laravel::Result<()> {
    assert_index_definition("idx_categories_path_gist", "USING gist").await
}

#[laravel::test]
async fn media_hierarchy_schema_supports_series_tree_and_nullable_positions(_app: Application) -> laravel::Result<()> {
    assert_column("series", "parent_id", "uuid", "YES").await?;
    assert_column("series", "kind", "character varying", "YES").await?;
    let kind_length = db::query!(
        "SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'series' AND column_name = 'kind'
           AND character_maximum_length = 50"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or_default();
    assert_eq!(kind_length, 1, "expected series.kind to be limited to 50 characters");
    assert_constraint("series", "series_no_self_parent", &["CHECK", "parent_id", "<>"]).await?;
    assert_constraint(
        "series",
        "series_parent_id_foreign",
        &["FOREIGN KEY (parent_id)", "REFERENCES series(id)", "ON DELETE CASCADE"],
    )
    .await?;
    assert_index_definition("idx_series_parent", "USING btree (parent_id)").await?;

    assert_column("seriables", "position", "integer", "YES").await?;
    let position_default = db::query!(
        "SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'seriables' AND column_name = 'position'
           AND column_default IS NULL"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or_default();
    assert_eq!(
        position_default, 1,
        "expected nullable seriables.position without default"
    );

    for (table, base_column, folder_table) in [
        ("audios", "base_audio_id", "audios"),
        ("videos", "base_video_id", "videos"),
    ] {
        assert_column(table, base_column, "uuid", "YES").await?;
        assert_column(table, "keep_priority", "smallint", "NO").await?;
        assert_column_default(table, "keep_priority", "1").await?;
        assert_column(table, "file_last_modified_at", "timestamp with time zone", "YES").await?;
        assert_column(table, "folder", "character varying", "YES").await?;
        let folder_length = db::query!(
            "SELECT COUNT(*) FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = {table} AND column_name = 'folder'
               AND character_maximum_length = 1000"
        )
        .scalar::<i64>()
        .await?
        .unwrap_or_default();
        assert_eq!(
            folder_length, 1,
            "expected {table}.folder to be limited to 1000 characters"
        );

        let fk_name = format!("{table}_{base_column}_fkey");
        let expected_reference = format!("REFERENCES {folder_table}(id)");
        let expected_column = format!("FOREIGN KEY ({base_column})");
        assert_constraint(
            table,
            &fk_name,
            &[
                "ON DELETE SET NULL",
                expected_reference.as_str(),
                expected_column.as_str(),
            ],
        )
        .await?;
        let base_index = format!("idx_{table}_{base_column}");
        let keep_index = format!("idx_{table}_keep_priority");
        assert_index_definition(&base_index, &format!("USING btree ({base_column})")).await?;
        assert_index_definition(&keep_index, "USING btree (keep_priority)").await?;
    }

    assert_column("videos", "animated_preview_path", "character varying", "YES").await?;
    let preview_length = db::query!(
        "SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'videos' AND column_name = 'animated_preview_path'
           AND character_maximum_length = 1000"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or_default();
    assert_eq!(
        preview_length, 1,
        "expected videos.animated_preview_path to be limited to 1000 characters"
    );

    Ok(())
}

#[laravel::test]
async fn entity_code_columns_are_renamed_to_work_code_and_event_code(_app: Application) -> laravel::Result<()> {
    for (table, column, expected_comment) in [
        ("manuscripts", "work_code", "رمز المصنف"),
        ("audios", "event_code", "رمز الحدث"),
        ("videos", "event_code", "رمز الحدث"),
    ] {
        assert_column(table, column, "character varying", "YES").await?;

        let length = db::query!(
            "SELECT character_maximum_length FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = {table} AND column_name = {column}"
        )
        .scalar::<i32>()
        .await?;
        assert_eq!(length, Some(50), "expected {table}.{column} to be varchar(50)");

        let old_columns = db::query!(
            "SELECT COUNT(*) FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = {table} AND column_name = 'code'"
        )
        .scalar::<i64>()
        .await?
        .unwrap_or_default();
        assert_eq!(old_columns, 0, "expected {table}.code to be renamed");

        let unique_or_foreign = db::query!(
            "SELECT COUNT(*) FROM pg_constraint c
             JOIN pg_class t ON t.oid = c.conrelid
             JOIN pg_namespace n ON n.oid = t.relnamespace
             JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
             WHERE n.nspname = 'public' AND t.relname = {table} AND a.attname = {column}
               AND c.contype IN ('u', 'f')"
        )
        .scalar::<i64>()
        .await?
        .unwrap_or_default();
        assert_eq!(
            unique_or_foreign, 0,
            "expected {table}.{column} to stay non-unique and non-FK"
        );

        let comment = db::query!(
            "SELECT d.description FROM pg_description d
             JOIN pg_class c ON c.oid = d.objoid
             JOIN pg_namespace n ON n.oid = c.relnamespace
             JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = d.objsubid
             WHERE n.nspname = 'public' AND c.relname = {table} AND a.attname = {column}
               AND d.classoid = 'pg_class'::regclass"
        )
        .scalar::<String>()
        .await?;
        assert_eq!(comment.as_deref(), Some(expected_comment));
    }

    for (table, column) in [
        ("languages", "code"),
        ("publishers", "country_code"),
        ("videos", "video_codec"),
        ("videos", "audio_codec"),
    ] {
        let untouched = db::query!(
            "SELECT COUNT(*) FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = {table} AND column_name = {column}"
        )
        .scalar::<i64>()
        .await?
        .unwrap_or_default();
        assert_eq!(untouched, 1, "expected {table}.{column} to remain untouched");
    }

    Ok(())
}

#[laravel::test]
async fn copy_symbol_columns_and_composite_unique_indexes_exist(_app: Application) -> laravel::Result<()> {
    for (table, group_column, comment, index_name) in [
        (
            "manuscripts",
            "work_code",
            "رمز النسخة",
            "uq_manuscripts_work_copy_symbol",
        ),
        ("audios", "event_code", "رمز التسجيل", "uq_audios_event_copy_symbol"),
        ("videos", "event_code", "رمز التسجيل", "uq_videos_event_copy_symbol"),
    ] {
        assert_column(table, "copy_symbol", "character varying", "YES").await?;

        let length = db::query!(
            "SELECT character_maximum_length FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = {table} AND column_name = 'copy_symbol'"
        )
        .scalar::<i32>()
        .await?;
        assert_eq!(length, Some(20), "expected {table}.copy_symbol to be varchar(20)");
        let default = db::query!(
            "SELECT column_default FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = {table} AND column_name = 'copy_symbol'"
        )
        .scalar::<Option<String>>()
        .await?
        .flatten();
        assert!(default.is_none(), "expected {table}.copy_symbol to have no default");

        let column_comment = db::query!(
            "SELECT d.description FROM pg_description d
             JOIN pg_class c ON c.oid = d.objoid
             JOIN pg_namespace n ON n.oid = c.relnamespace
             JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = d.objsubid
             WHERE n.nspname = 'public' AND c.relname = {table} AND a.attname = 'copy_symbol'
               AND d.classoid = 'pg_class'::regclass"
        )
        .scalar::<String>()
        .await?;
        assert_eq!(column_comment.as_deref(), Some(comment));

        let definition = db::query!(
            "SELECT indexdef FROM pg_indexes
             WHERE schemaname = 'public' AND tablename = {table} AND indexname = {index_name}"
        )
        .scalar::<String>()
        .await?;
        let expected =
            format!("CREATE UNIQUE INDEX {index_name} ON public.{table} USING btree ({group_column}, copy_symbol)");
        assert_eq!(
            definition.as_deref(),
            Some(expected.as_str()),
            "expected a full composite unique index without a partial predicate"
        );
        assert!(!definition.as_deref().unwrap_or_default().contains("WHERE"));
    }

    Ok(())
}

#[laravel::test]
async fn the_categorizables_pivot_stays_unique(_app: Application) -> laravel::Result<()> {
    let definition = db::query!(
        "SELECT indexdef FROM pg_indexes
         WHERE schemaname = 'public' AND tablename = 'categorizables' AND indexname = 'categorizables_pkey'"
    )
    .scalar::<String>()
    .await?;

    let definition = definition.expect("expected the categorizables primary key");
    assert!(definition.contains("UNIQUE"));
    assert!(definition.contains("(category_id, entity_type, entity_id)"));

    Ok(())
}

async fn assert_index_definition(name: &str, expected: &str) -> laravel::Result<()> {
    let definition = db::query!("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname = {name}")
        .scalar::<String>()
        .await?;

    let definition = definition.unwrap_or_else(|| panic!("expected index `{name}` to exist"));
    assert!(
        definition.contains(expected),
        "expected index `{name}` to be defined with `{expected}`, found: {definition}"
    );

    Ok(())
}

async fn assert_column(table: &str, column: &str, data_type: &str, is_nullable: &str) -> laravel::Result<()> {
    let found = db::query!(
        "SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = {table} AND column_name = {column}
           AND data_type = {data_type} AND is_nullable = {is_nullable}"
    )
    .scalar::<i64>()
    .await?
    .unwrap_or_default();

    assert_eq!(
        found, 1,
        "expected {table}.{column} to be {data_type} (nullable={is_nullable})"
    );

    Ok(())
}

async fn assert_column_default(table: &str, column: &str, expected: &str) -> laravel::Result<()> {
    let definition = db::query!(
        "SELECT column_default FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = {table} AND column_name = {column}"
    )
    .scalar::<String>()
    .await?;

    let definition = definition.unwrap_or_else(|| panic!("expected a default for {table}.{column}"));
    assert!(
        definition.contains(expected),
        "expected {table}.{column} default to contain `{expected}`, found: {definition}"
    );

    Ok(())
}

async fn assert_constraint(table: &str, name: &str, expected: &[&str]) -> laravel::Result<()> {
    let definition = db::query!(
        "SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
         JOIN pg_class t ON t.oid = c.conrelid
         JOIN pg_namespace n ON n.oid = t.relnamespace
         WHERE n.nspname = 'public' AND t.relname = {table} AND c.conname = {name}"
    )
    .scalar::<String>()
    .await?;

    let definition = definition.unwrap_or_else(|| panic!("expected constraint `{name}` on `{table}`"));
    for expected in expected {
        assert!(
            definition.contains(expected),
            "expected constraint `{name}` to contain `{expected}`, found: {definition}"
        );
    }

    Ok(())
}

#[laravel::test]
async fn moving_a_category_updates_its_descendant_paths_and_depth(_app: Application) -> laravel::Result<()> {
    use app::models::Category;
    use laravel::model::update;

    let root = Category::factory().create().await?;
    let mut parent = Category::factory().child_of(&root).create().await?;
    let child = Category::factory().child_of(&parent).create().await?;

    let root_id = root.id;
    let root_path: Option<String> = db::query!("SELECT path::text AS path FROM categories WHERE id = {root_id}")
        .scalar()
        .await?;
    assert!(root_path.as_deref().is_some_and(|path| !path.is_empty()));

    update!(parent {
        parent_id: None::<laravel::str::Uuid>
    })
    .await?;

    let parent_id = parent.id;
    let child_id = child.id;
    let parent_path: Option<String> = db::query!("SELECT path::text AS path FROM categories WHERE id = {parent_id}")
        .scalar()
        .await?;
    let child_path: Option<String> = db::query!("SELECT path::text AS path FROM categories WHERE id = {child_id}")
        .scalar()
        .await?;
    let child_depth: Option<i16> = db::query!("SELECT depth FROM categories WHERE id = {child_id}")
        .scalar()
        .await?;

    let parent_path = parent_path.expect("the moved parent has a path");
    let child_path = child_path.expect("the child has a path");
    assert_ne!(child_path, parent_path);
    assert!(
        child_path.starts_with(&format!("{parent_path}.")),
        "{child_path} should descend from {parent_path}"
    );
    assert_eq!(child_depth, Some(1));

    Ok(())
}

async fn topic_path(id: laravel::str::Uuid) -> laravel::Result<Option<String>> {
    db::query!("SELECT path::text AS path FROM topics WHERE id = {id}")
        .scalar()
        .await
}

#[laravel::test]
async fn topics_maintain_ltree_paths_when_created_and_moved(_app: Application) -> laravel::Result<()> {
    use app::models::Topic;
    use laravel::model::update;

    let root = Topic::factory().create().await?;
    let mut child = Topic::factory().child_of(&root).create().await?;
    let grandchild = Topic::factory().child_of(&child).create().await?;

    let root_path = topic_path(root.id).await?.expect("the root has a path");
    let child_path = topic_path(child.id).await?.expect("the child has a path");
    let grandchild_path = topic_path(grandchild.id).await?.expect("the grandchild has a path");
    assert!(child_path.starts_with(&format!("{root_path}.")));
    assert!(grandchild_path.starts_with(&format!("{child_path}.")));

    update!(child {
        parent_id: None::<laravel::str::Uuid>
    })
    .await?;

    let moved_child_path = topic_path(child.id).await?.expect("the moved child has a path");
    let moved_grandchild_path = topic_path(grandchild.id).await?.expect("the descendant has a path");
    assert!(!moved_child_path.starts_with(&format!("{root_path}.")));
    assert!(moved_grandchild_path.starts_with(&format!("{moved_child_path}.")));

    Ok(())
}

#[laravel::test]
async fn cache_tables_use_timestamp_expirations(_app: Application) -> laravel::Result<()> {
    for table in ["cache", "cache_locks"] {
        let data_type = db::query!(
            "SELECT data_type FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = {table} AND column_name = 'expiration'"
        )
        .scalar::<String>()
        .await?;

        assert_eq!(data_type.as_deref(), Some("timestamp with time zone"));
    }

    Ok(())
}

#[laravel::test]
async fn hardened_constraints_and_indexes_are_applied(_app: Application) -> laravel::Result<()> {
    assert_constraint(
        "comments",
        "chk_comments_entity_type",
        &[
            "CHECK",
            "'book'",
            "'manuscript'",
            "'audio'",
            "'video'",
            "'content_node'",
        ],
    )
    .await?;
    assert_constraint(
        "notes",
        "chk_notes_entity_type",
        &[
            "CHECK",
            "'book'",
            "'manuscript'",
            "'audio'",
            "'video'",
            "'content_node'",
        ],
    )
    .await?;
    assert_constraint(
        "users",
        "chk_users_role",
        &["CHECK", "'super_admin'", "'verified_researcher'", "'guest'"],
    )
    .await?;

    assert_index_definition("uq_collections_slug", "CREATE UNIQUE INDEX").await?;
    assert_index_definition("uq_collections_slug", "USING btree (slug) WHERE (slug IS NOT NULL)").await?;
    assert_index_definition("uq_content_nodes_entity_slug", "CREATE UNIQUE INDEX").await?;
    assert_index_definition(
        "uq_content_nodes_entity_slug",
        "USING btree (entity_type, entity_id, slug)",
    )
    .await?;
    assert_index_definition(
        "idx_comments_feed",
        "USING btree (created_at DESC, id DESC) WHERE (deleted_at IS NULL)",
    )
    .await?;
    assert_index_definition(
        "idx_notes_feed",
        "USING btree (created_at DESC, id DESC) WHERE (deleted_at IS NULL)",
    )
    .await?;
    assert_index_definition(
        "idx_content_nodes_entity_order",
        "USING btree (entity_type, entity_id, \"order\", created_at)",
    )
    .await?;
    assert_index_definition(
        "idx_node_revisions_lookup",
        "USING btree (node_type, node_id, version_number DESC)",
    )
    .await?;

    Ok(())
}
