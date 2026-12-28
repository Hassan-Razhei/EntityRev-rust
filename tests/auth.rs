use app::models::{User, UserRole};
use laravel::testing::prelude::*;

const FROZEN: &str = "تم تجميد هذا الحساب من قبل إدارة المنظومة. يرجى مراجعة إدارة الأرشيف.";

#[laravel::test]
async fn a_guest_is_redirected_to_login_from_a_protected_route(app: Application) {
    app.get("/dashboard").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn a_user_can_log_in_with_email_and_password(app: Application) -> laravel::Result<()> {
    let user = User::factory().super_admin().create().await?;

    let response = app
        .post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;

    response.assert_redirect_to("/dashboard").assert_authenticated_as(&user);

    app.get("/dashboard")
        .with_cookies_from(&response)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard");

    Ok(())
}

#[laravel::test]
async fn wrong_credentials_keep_the_guest_on_the_login_page(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.post("/login")
        .form([("email", user.email.as_str()), ("password", "wrong-password")])
        .await
        .assert_redirect()
        .assert_invalid(&["email"])
        .assert_invalid_messages(&[("email", "The provided credentials do not match our records.")])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn a_frozen_account_cannot_log_in(app: Application) -> laravel::Result<()> {
    let user = User::factory().inactive().create().await?;

    app.post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await
        .assert_redirect()
        .assert_invalid(&["email"])
        .assert_invalid_messages(&[("email", FROZEN)])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn logging_in_returns_to_the_intended_page(app: Application) -> laravel::Result<()> {
    let user = User::factory().super_admin().create().await?;

    let guest = app.get("/superadmin/dashboard").await;
    guest.assert_redirect_to("/login");

    app.post("/login")
        .with_cookies_from(&guest)
        .form([("email", user.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/superadmin/dashboard")
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn a_logged_in_user_skips_the_login_page(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.get("/login")
        .acting_as(&user)
        .await
        .assert_redirect_to("/dashboard");

    Ok(())
}

#[laravel::test]
async fn logging_out_ends_the_session(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    let login = app
        .post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_authenticated_as(&user);

    let logout = app.post("/logout").with_cookies_from(&login).await;
    logout.assert_redirect_to("/").assert_guest();

    app.get("/dashboard")
        .with_cookies_from(&logout)
        .await
        .assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn a_frozen_user_is_logged_out_and_denied(app: Application) -> laravel::Result<()> {
    let user = User::factory().super_admin().inactive().create().await?;

    let response = app.get("/superadmin/dashboard").acting_as(&user).await;
    response.assert_status(403).assert_guest();
    response
        .assert_inertia()
        .component("Error")
        .equals("error.status", 403)
        .equals("error.message", FROZEN);

    Ok(())
}

#[laravel::test]
async fn the_superadmin_cockpit_is_closed_to_other_roles(app: Application) -> laravel::Result<()> {
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let admin = User::factory().super_admin().create().await?;

    app.get("/superadmin/dashboard")
        .acting_as(&researcher)
        .await
        .assert_status(403);

    app.get("/superadmin/dashboard").acting_as(&admin).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn the_role_middleware_accepts_any_listed_role(app: Application) -> laravel::Result<()> {
    let editor = User::factory().with_role(UserRole::Editor).create().await?;
    let researcher = User::factory().with_role(UserRole::Researcher).create().await?;
    let admin = User::factory().super_admin().create().await?;

    app.get("/studio/resume")
        .acting_as(&editor)
        .await
        .assert_redirect_to("/dashboard");
    app.get("/studio/resume")
        .acting_as(&admin)
        .await
        .assert_redirect_to("/dashboard");

    let denied = app.get("/studio/resume").acting_as(&researcher).await;
    denied.assert_status(403).assert_inertia().component("Error");

    Ok(())
}

#[laravel::test]
async fn validation_rejects_a_missing_password(app: Application) {
    app.post("/login")
        .form([("email", "admin@admin.com")])
        .await
        .assert_redirect()
        .assert_invalid(&["password"]);
}

#[laravel::test]
async fn a_guest_can_register_and_is_logged_in(app: Application) -> laravel::Result<()> {
    let response = app
        .post("/register")
        .form([
            ("name", "New Reader"),
            ("email", "New@Example.com"),
            ("password", "secret-password"),
            ("password_confirmation", "secret-password"),
        ])
        .await;

    let user = User::first_where(User::email.eq("new@example.com"))
        .await?
        .expect("the user was stored");

    response.assert_redirect_to("/dashboard").assert_authenticated_as(&user);
    assert_eq!(user.role, UserRole::Guest);
    assert!(user.is_active);

    app.get("/dashboard").with_cookies_from(&response).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn registration_validates_its_fields(app: Application) -> laravel::Result<()> {
    app.post("/register")
        .form([
            ("name", ""),
            ("email", "not-an-email"),
            ("password", "short"),
            ("password_confirmation", "different"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["name", "email", "password"]);

    Ok(())
}

#[laravel::test]
async fn a_registered_email_cannot_be_reused(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.post("/register")
        .form([
            ("name", "Copy"),
            ("email", user.email.as_str()),
            ("password", "secret-password"),
            ("password_confirmation", "secret-password"),
        ])
        .await
        .assert_redirect()
        .assert_invalid(&["email"]);

    Ok(())
}

#[laravel::test]
async fn a_logged_in_user_skips_the_register_page(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.get("/register")
        .acting_as(&user)
        .await
        .assert_redirect_to("/dashboard");

    Ok(())
}

#[laravel::test]
async fn repeated_login_attempts_are_rate_limited(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    for _ in 0..5 {
        app.post("/login")
            .form([("email", user.email.as_str()), ("password", "wrong-password")])
            .await
            .assert_redirect();
    }

    app.post("/login")
        .form([("email", user.email.as_str()), ("password", "wrong-password")])
        .await
        .assert_status(429);

    Ok(())
}
