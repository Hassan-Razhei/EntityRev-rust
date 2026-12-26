// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.bookables (
    booker_id uuid NOT NULL,
    bookable_type character varying(50) NOT NULL,
    bookable_id uuid NOT NULL,
    role character varying(50) NOT NULL,
    order_index integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    notes text,
    CONSTRAINT chk_bookables_role CHECK (((role)::text = ANY ((ARRAY['contributor'::character varying, 'investigator'::character varying, 'scribe'::character varying, 'translator'::character varying, 'reviser'::character varying, 'reader'::character varying, 'commentator'::character varying, 'preface_writer'::character varying])::text[])))
);

ALTER TABLE ONLY public.bookables
    ADD CONSTRAINT bookables_pkey PRIMARY KEY (booker_id, bookable_type, bookable_id, role);

ALTER TABLE ONLY public.bookables
    ADD CONSTRAINT bookables_booker_id_foreign FOREIGN KEY (booker_id) REFERENCES public.bookers(id) ON DELETE CASCADE;

CREATE INDEX idx_bookables_entity ON public.bookables USING btree (bookable_type, bookable_id, role);

COMMENT ON TABLE public.bookables IS 'جسر ربط';

COMMENT ON COLUMN public.bookables.booker_id IS 'المساهم';

COMMENT ON COLUMN public.bookables.bookable_type IS 'نوع الأصل';

COMMENT ON COLUMN public.bookables.bookable_id IS 'معرف الأصل';

COMMENT ON COLUMN public.bookables.role IS 'دور المساهم';

COMMENT ON COLUMN public.bookables.order_index IS 'ترتيب المساهم';

COMMENT ON COLUMN public.bookables.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.bookables.notes IS 'ملاحظات';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
