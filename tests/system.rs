use app::actions::system::{commands::SystemCommand, sandbox_root};
use app::models::{User, UserRole};
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn the_legacy_system_commands_route_redirects_super_admins_to_the_safe_commands_view(
    app: Application,
) -> laravel::Result<()> {
    app.get("/system/commands").await.assert_redirect_to("/login");

    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    app.get("/system/commands").acting_as(&editor).await.assert_status(403);

    let admin = User::factory().super_admin().create().await?;
    app.get("/system/commands")
        .acting_as(&admin)
        .await
        .assert_redirect_to("/superadmin/dashboard#commands");

    Ok(())
}

#[laravel::test]
async fn system_endpoints_are_forbidden_to_non_super_admins(app: Application) -> laravel::Result<()> {
    let editor = User::factory().with_role(UserRole::Editor).create().await?;

    app.post("/api/system/run-command")
        .acting_as(&editor)
        .json(json!({ "command": "cache:clear" }))
        .await
        .assert_forbidden();

    app.post("/api/system/list-files")
        .acting_as(&editor)
        .json(json!({ "path": "" }))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn system_unknown_commands_are_rejected(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;

    for command in ["rm -rf /", "migrate", "cache:clear --force", "php artisan inspire"] {
        app.post("/api/system/run-command")
            .acting_as(&admin)
            .json(json!({ "command": command }))
            .await
            .assert_unprocessable()
            .assert_json_path(
                "message",
                "الأمر المطلوب غير مسموح به. اختر أحد الأوامر المعتمدة في وحدة الأوامر.",
            );
    }

    Ok(())
}

#[laravel::test]
async fn system_file_paths_may_not_escape_the_sandbox(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;

    for path in ["../..", "public/../../.."] {
        app.post("/api/system/list-files")
            .acting_as(&admin)
            .json(json!({ "path": path }))
            .await
            .assert_unprocessable()
            .assert_json_path("message", "المسار المطلوب غير مسموح به.");
    }

    for path in ["/etc", "/etc/passwd"] {
        app.post("/api/system/list-files")
            .acting_as(&admin)
            .json(json!({ "path": path }))
            .await
            .assert_unprocessable()
            .assert_json_path("message", "المسار المطلوب خارج نطاق التخزين المسموح.");
    }

    Ok(())
}

#[laravel::test]
async fn system_symlinks_out_of_the_sandbox_are_rejected(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let root = sandbox_root();
    std::fs::create_dir_all(&root)?;
    let link = root.join(format!("system-escape-link-{}", std::process::id()));

    #[cfg(unix)]
    {
        let _ = std::fs::remove_file(&link);
        std::os::unix::fs::symlink("/etc", &link)?;

        app.post("/api/system/list-files")
            .acting_as(&admin)
            .json(json!({ "path": link.file_name().unwrap().to_string_lossy() }))
            .await
            .assert_unprocessable()
            .assert_json_path("message", "المسار المطلوب خارج نطاق التخزين المسموح.");

        std::fs::remove_file(&link)?;
    }

    Ok(())
}

#[laravel::test]
async fn system_runs_a_whitelisted_command(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;

    app.post("/api/system/run-command")
        .acting_as(&admin)
        .json(json!({ "command": "inspire" }))
        .await
        .assert_ok()
        .assert_json_path("command", "inspire")
        .assert_json_path_where("output", |output: String| !output.trim().is_empty());

    app.post("/api/system/run-command")
        .acting_as(&admin)
        .json(json!({ "command": "migrate:status" }))
        .await
        .assert_ok()
        .assert_json_path("command", "migrate:status")
        .assert_json_path_where("output", |output: String| output.starts_with("Migration"));

    app.post("/api/system/run-command")
        .acting_as(&admin)
        .json(json!({ "command": "route:list" }))
        .await
        .assert_ok()
        .assert_json_path("command", "route:list")
        .assert_json_path_where("output", |output: String| output.contains("/api/system/run-command"));

    Ok(())
}

#[laravel::test]
async fn system_lists_files_inside_the_sandbox(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let directory = sandbox_root().join(format!("system-listing-test-{}", std::process::id()));
    let name = directory.file_name().unwrap().to_string_lossy().into_owned();
    let _ = std::fs::remove_dir_all(&directory);
    std::fs::create_dir_all(directory.join("nested"))?;
    std::fs::write(directory.join("readme.txt"), b"hello")?;

    app.post("/api/system/list-files")
        .acting_as(&admin)
        .json(json!({ "path": name }))
        .await
        .assert_ok()
        .assert_json_path("path", &name)
        .assert_json_path("items.0.name", "nested")
        .assert_json_path("items.0.kind", "directory")
        .assert_json_path("items.1.name", "readme.txt")
        .assert_json_path("items.1.kind", "file")
        .assert_json_path("items.1.size", 5)
        .assert_json_count_at("items", 2);

    std::fs::remove_dir_all(&directory)?;

    Ok(())
}

#[laravel::test]
fn system_db_seed_is_covered_by_parsing_only() {
    assert_eq!(SystemCommand::parse("db:seed"), Some(SystemCommand::DbSeed));
    assert_eq!(SystemCommand::parse("db:seed --force"), None);
    assert_eq!(SystemCommand::parse("migrate"), None);
}
