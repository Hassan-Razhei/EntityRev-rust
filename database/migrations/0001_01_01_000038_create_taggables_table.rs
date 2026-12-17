// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.taggables (
    tag_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE ONLY public.taggables
    ADD CONSTRAINT taggables_pkey PRIMARY KEY (tag_id, entity_type, entity_id);

ALTER TABLE ONLY public.taggables
    ADD CONSTRAINT taggables_tag_id_foreign FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;

CREATE INDEX idx_taggables_entity ON public.taggables USING btree (entity_type, entity_id);

COMMENT ON TABLE public.taggables IS 'جسر ربط';

COMMENT ON COLUMN public.taggables.entity_type IS 'نوع الكيان';

COMMENT ON COLUMN public.taggables.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.taggables.created_at IS 'تاريخ الإنشاء';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
