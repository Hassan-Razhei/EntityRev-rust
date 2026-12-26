// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.series_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.series (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    title character varying(255) NOT NULL,
    slug character varying(255),
    description text,
    author_id uuid,
    items_count integer DEFAULT 0 NOT NULL,
    order_column integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    parent_id uuid,
    kind character varying(50),
    canonical_urn character varying(255),
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid
);

ALTER SEQUENCE public.series_serial_number_seq OWNED BY public.series.serial_number;

ALTER TABLE ONLY public.series ALTER COLUMN serial_number SET DEFAULT nextval('public.series_serial_number_seq'::regclass);

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_slug_unique UNIQUE (slug);

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_author_id_foreign FOREIGN KEY (author_id) REFERENCES public.authors(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_no_self_parent CHECK (parent_id IS NULL OR parent_id <> id);

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_parent_id_foreign FOREIGN KEY (parent_id) REFERENCES public.series(id) ON DELETE CASCADE;

CREATE INDEX idx_series_author ON public.series USING btree (author_id);

CREATE INDEX idx_series_parent ON public.series USING btree (parent_id);

CREATE INDEX idx_series_slug ON public.series USING btree (slug);

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_canonical_urn_key UNIQUE (canonical_urn);

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_series_metadata_gin ON public.series USING gin (metadata);

COMMENT ON TABLE public.series IS 'السلاسل';

COMMENT ON COLUMN public.series.id IS 'المعرّف';

COMMENT ON COLUMN public.series.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.series.title IS 'عنوان السلسلة';

COMMENT ON COLUMN public.series.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.series.description IS 'الوصف';

COMMENT ON COLUMN public.series.author_id IS 'عالم السلسلة';

COMMENT ON COLUMN public.series.items_count IS 'عدد الأجزاء';

COMMENT ON COLUMN public.series.order_column IS 'ترتيب السلسلة';

COMMENT ON COLUMN public.series.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.series.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.series.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.series.parent_id IS 'السلسلة الأب';

COMMENT ON COLUMN public.series.kind IS 'نوع عقدة السلسلة (program, series, ...)';

COMMENT ON COLUMN public.series.canonical_urn IS 'المعرف الكوني';
COMMENT ON COLUMN public.series.metadata IS 'البيانات الوصفية';
COMMENT ON COLUMN public.series.created_by IS 'أنشئ بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
