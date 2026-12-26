// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.seriables (
    series_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    "position" integer,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE ONLY public.seriables
    ADD CONSTRAINT seriables_pkey PRIMARY KEY (series_id, entity_type, entity_id);

ALTER TABLE ONLY public.seriables
    ADD CONSTRAINT seriables_series_id_foreign FOREIGN KEY (series_id) REFERENCES public.series(id) ON DELETE CASCADE;

CREATE INDEX idx_seriables_entity ON public.seriables USING btree (entity_type, entity_id);

COMMENT ON TABLE public.seriables IS 'جسر ربط';

COMMENT ON COLUMN public.seriables.entity_type IS 'نوع الكيان';

COMMENT ON COLUMN public.seriables.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.seriables."position" IS 'ترتيب الحلقة داخل السلسلة؛ NULL يعني غير محسوم';

COMMENT ON COLUMN public.seriables.created_at IS 'تاريخ الإنشاء';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
