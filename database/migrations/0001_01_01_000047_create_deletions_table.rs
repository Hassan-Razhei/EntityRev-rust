// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.deletions (
    id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    user_id uuid,
    reason text,
    snapshot_data jsonb NOT NULL,
    deleted_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE ONLY public.deletions
    ADD CONSTRAINT deletions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.deletions
    ADD CONSTRAINT deletions_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_deletions_date ON public.deletions USING btree (deleted_at);

CREATE INDEX idx_deletions_entity ON public.deletions USING btree (entity_type, entity_id);

CREATE INDEX idx_deletions_user ON public.deletions USING btree (user_id);

COMMENT ON TABLE public.deletions IS 'الحذف';

COMMENT ON COLUMN public.deletions.id IS 'المعرّف';

COMMENT ON COLUMN public.deletions.entity_type IS 'نوع الكيان';

COMMENT ON COLUMN public.deletions.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.deletions.reason IS 'مسوغ الحذف';

COMMENT ON COLUMN public.deletions.snapshot_data IS 'وثيقة الكيان';

COMMENT ON COLUMN public.deletions.deleted_at IS 'تاريخ الحذف';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
