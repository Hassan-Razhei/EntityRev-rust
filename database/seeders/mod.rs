use laravel::db::seeder;

mod content;
mod interactions;
mod languages;
mod library;
mod taxonomy;
mod users;

pub use content::content;
pub use interactions::interactions;
pub use languages::languages;
pub use library::library;
pub use taxonomy::taxonomy;
pub use users::users;

/// Seed the development dataset: accounts, languages, taxonomies, library works, content trees,
/// and the interactions that hang off them.
///
/// Each seeder matches rows by a stable key, so running `db:seed` again adds nothing new.
#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    users().await?;
    languages().await?;
    taxonomy().await?;
    library().await?;
    content().await?;
    interactions().await?;

    Ok(())
}
