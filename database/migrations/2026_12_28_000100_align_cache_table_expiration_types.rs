// Align the database cache tables with the framework's timestamp-based expiry contract.
use laravel::db::Transaction;

const SQL: &str = r#"ALTER TABLE public.cache
    ALTER COLUMN expiration TYPE timestamp(6) with time zone
    USING to_timestamp(expiration);

ALTER TABLE public.cache_locks
    ALTER COLUMN expiration TYPE timestamp(6) with time zone
    USING to_timestamp(expiration);

CREATE INDEX idx_cache_expiration ON public.cache USING btree (expiration);
CREATE INDEX idx_cache_locks_expiration ON public.cache_locks USING btree (expiration);
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
