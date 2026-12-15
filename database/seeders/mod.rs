use laravel::db::seeder;

mod poc_categories;
mod poc_users;

pub use poc_categories::poc_categories;
pub use poc_users::poc_users;

/// Seed the local PoC dataset: the role accounts and the PHP installation's categories.
#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    poc_users().await?;
    poc_categories().await?;

    Ok(())
}
