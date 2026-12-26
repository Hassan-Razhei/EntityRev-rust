// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.collectables (
    collection_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    order_column integer DEFAULT 0 NOT NULL,
    added_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    notes text
);

ALTER TABLE ONLY public.collectables
    ADD CONSTRAINT collectables_pkey PRIMARY KEY (collection_id, entity_type, entity_id);

ALTER TABLE ONLY public.collectables
    ADD CONSTRAINT collectables_collection_id_foreign FOREIGN KEY (collection_id) REFERENCES public.collections(id) ON DELETE CASCADE;

CREATE INDEX idx_collectables_entity ON public.collectables USING btree (entity_type, entity_id);

COMMENT ON TABLE public.collectables IS 'جسر ربط';

COMMENT ON COLUMN public.collectables.entity_type IS 'نوع الكيان';

COMMENT ON COLUMN public.collectables.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.collectables.order_column IS 'ترتيب الكيان';

COMMENT ON COLUMN public.collectables.added_at IS 'تاريخ الإضافة';

COMMENT ON COLUMN public.collectables.notes IS 'ملاحظات';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
