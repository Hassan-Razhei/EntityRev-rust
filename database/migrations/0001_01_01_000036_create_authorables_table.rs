// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.authorables (
    author_id uuid NOT NULL,
    authorable_type character varying(50) NOT NULL,
    authorable_id uuid NOT NULL,
    is_primary boolean DEFAULT true NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    order_index integer DEFAULT 0 NOT NULL
);

ALTER TABLE ONLY public.authorables
    ADD CONSTRAINT authorables_pkey PRIMARY KEY (author_id, authorable_type, authorable_id);

ALTER TABLE ONLY public.authorables
    ADD CONSTRAINT authorables_author_id_foreign FOREIGN KEY (author_id) REFERENCES public.authors(id) ON DELETE CASCADE;

CREATE INDEX idx_authorables_entity ON public.authorables USING btree (authorable_type, authorable_id);

COMMENT ON TABLE public.authorables IS 'جسر ربط';

COMMENT ON COLUMN public.authorables.author_id IS 'المؤلف';

COMMENT ON COLUMN public.authorables.authorable_type IS 'نوع الأصل';

COMMENT ON COLUMN public.authorables.authorable_id IS 'معرف الأصل';

COMMENT ON COLUMN public.authorables.is_primary IS 'المؤلف الرئيسي';

COMMENT ON COLUMN public.authorables.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.authorables.order_index IS 'ترتيب المؤلف';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
