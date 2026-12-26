// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.categorizables (
    category_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    is_primary boolean DEFAULT false NOT NULL
);

ALTER TABLE ONLY public.categorizables
    ADD CONSTRAINT categorizables_pkey PRIMARY KEY (category_id, entity_type, entity_id);

ALTER TABLE ONLY public.categorizables
    ADD CONSTRAINT categorizables_category_id_foreign FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE CASCADE;

CREATE INDEX idx_categorizables_entity ON public.categorizables USING btree (entity_type, entity_id);

COMMENT ON TABLE public.categorizables IS 'جسر ربط';

COMMENT ON COLUMN public.categorizables.entity_type IS 'نوع الكيان';

COMMENT ON COLUMN public.categorizables.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.categorizables.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.categorizables.is_primary IS 'التصنيف الرئيسي';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
