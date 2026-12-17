// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE UNLOGGED TABLE public.studio_locks (
    node_id uuid NOT NULL,
    user_id uuid NOT NULL,
    lock_token character varying(100) NOT NULL,
    locked_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at timestamp(6) with time zone NOT NULL
);

ALTER TABLE ONLY public.studio_locks
    ADD CONSTRAINT studio_locks_pkey PRIMARY KEY (node_id);

CREATE INDEX idx_studio_locks_expires ON public.studio_locks USING btree (expires_at);

COMMENT ON TABLE public.studio_locks IS 'أقفال التحرير';

COMMENT ON COLUMN public.studio_locks.node_id IS 'معرف العقدة';

COMMENT ON COLUMN public.studio_locks.user_id IS 'حائز القفل';

COMMENT ON COLUMN public.studio_locks.lock_token IS 'رمز القفل';

COMMENT ON COLUMN public.studio_locks.locked_at IS 'حيازة القفل';

COMMENT ON COLUMN public.studio_locks.expires_at IS 'انتهاء صلاحية';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
