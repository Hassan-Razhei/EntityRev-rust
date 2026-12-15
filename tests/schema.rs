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

    assert_eq!(triggers, 9);

    Ok(())
}

#[laravel::test]
async fn the_content_tree_functions_are_preserved(_app: Application) -> laravel::Result<()> {
    let names = [
        "move_content_node",
        "normalize_arabic_text",
        "fn_generate_entity_lock_key",
        "trg_sync_category_path",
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
