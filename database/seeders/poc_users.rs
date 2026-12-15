use laravel::db::{self, AssertSqlSafe, seeder};

const USERS: &str = include_str!("data/poc_users.sql");

/// Create the thirteen PoC accounts used by the demo, one per role plus one frozen user.
#[seeder]
pub async fn poc_users() -> laravel::Result<()> {
    db::default_connection()?
        .query(AssertSqlSafe(USERS))
        .unprepared()
        .await?;

    Ok(())
}
