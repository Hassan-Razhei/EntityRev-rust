use laravel::db::{self, AssertSqlSafe, seeder};

const CATEGORIES: &str = include_str!("data/poc_categories.sql");
const CATEGORIZABLES: &str = include_str!("data/poc_categorizables.sql");

/// Copy the PHP installation's categories and their entity links into the Rust database.
#[seeder]
pub async fn poc_categories() -> laravel::Result<()> {
    for script in [CATEGORIES, CATEGORIZABLES] {
        db::default_connection()?
            .query(AssertSqlSafe(script))
            .unprepared()
            .await?;
    }

    Ok(())
}
