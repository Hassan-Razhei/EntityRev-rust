// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.tags_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.tags (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    type character varying(100) DEFAULT 'general'::character varying NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid
);

ALTER SEQUENCE public.tags_serial_number_seq OWNED BY public.tags.serial_number;

ALTER TABLE ONLY public.tags ALTER COLUMN serial_number SET DEFAULT nextval('public.tags_serial_number_seq'::regclass);

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_slug_unique UNIQUE (slug);

CREATE INDEX idx_tags_type ON public.tags USING btree (type);

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_tags_metadata_gin ON public.tags USING gin (metadata);

COMMENT ON TABLE public.tags IS 'الوسوم الحرة';

COMMENT ON COLUMN public.tags.id IS 'المعرّف';

COMMENT ON COLUMN public.tags.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.tags.name IS 'الاسم';

COMMENT ON COLUMN public.tags.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.tags.type IS 'نمط الوسم';

COMMENT ON COLUMN public.tags.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.tags.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.tags.metadata IS 'البيانات الوصفية';
COMMENT ON COLUMN public.tags.created_by IS 'أنشئ بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
