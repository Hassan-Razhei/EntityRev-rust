use laravel::db;
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_health_check_reports_ok(app: Application) {
    app.get("/up").await.assert_ok();
}

#[laravel::test]
async fn the_root_redirects_to_login(app: Application) {
    app.get("/").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn the_login_page_renders_with_inertia(app: Application) {
    app.get("/login")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Login");
}

#[laravel::test]
async fn the_booted_callback_reaches_the_database(_app: Application) -> laravel::Result<()> {
    let answer = db::query!("SELECT 1").scalar::<i32>().await?;

    assert_eq!(answer, Some(1));

    Ok(())
}
