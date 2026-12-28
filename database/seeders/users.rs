use laravel::db::seeder;
use laravel::model::create;

use crate::models::{User, UserRole};

/// The super admin's development credentials, kept from the original PoC dataset.
const ADMIN_EMAIL: &str = "admin@admin.com";
/// Every demo account except the super admin signs in with this password.
const DEMO_PASSWORD: &str = "password123";

/// Seed the development accounts: the super admin, one account per role, and a frozen user.
///
/// Accounts are matched by email, so running the seeder again leaves existing rows untouched.
#[seeder]
pub async fn users() -> laravel::Result<()> {
    if !matches!(laravel::config().app.env.as_str(), "local" | "testing") {
        return Ok(());
    }

    User::first_or_create(
        User::email.eq(ADMIN_EMAIL),
        create!(User::factory() {
            name: "مدير النظام الشامل",
            email: ADMIN_EMAIL,
            role: UserRole::SuperAdmin,
            is_active: true,
            password: "password",
        }),
    )
    .await?;

    for role in UserRole::ALL {
        let email = format!("{}@entityrev.test", role.value());
        User::first_or_create(
            User::email.eq(email.as_str()),
            create!(User::factory() {
                name: role.label(),
                email: email.as_str(),
                role,
                is_active: true,
                password: DEMO_PASSWORD,
            }),
        )
        .await?;
    }

    User::first_or_create(
        User::email.eq("inactive@entityrev.test"),
        create!(User::factory().inactive() {
            name: "حساب مجمد",
            email: "inactive@entityrev.test",
            role: UserRole::Guest,
            password: DEMO_PASSWORD,
        }),
    )
    .await?;

    Ok(())
}
