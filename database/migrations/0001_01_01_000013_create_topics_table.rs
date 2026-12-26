// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.topics_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.topics (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    description text,
    parent_id uuid,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    path public.ltree,
    canonical_urn character varying(255),
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid
);

ALTER SEQUENCE public.topics_serial_number_seq OWNED BY public.topics.serial_number;

ALTER TABLE ONLY public.topics ALTER COLUMN serial_number SET DEFAULT nextval('public.topics_serial_number_seq'::regclass);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_slug_unique UNIQUE (slug);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_parent_id_foreign FOREIGN KEY (parent_id) REFERENCES public.topics(id) ON DELETE CASCADE;

CREATE INDEX idx_topics_parent ON public.topics USING btree (parent_id);

CREATE INDEX idx_topics_path_gist ON public.topics USING gist (path);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_canonical_urn_key UNIQUE (canonical_urn);

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_topics_metadata_gin ON public.topics USING gin (metadata);

COMMENT ON TABLE public.topics IS 'الموضوعات والفنون';

COMMENT ON COLUMN public.topics.id IS 'المعرّف';

COMMENT ON COLUMN public.topics.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.topics.name IS 'الاسم';

COMMENT ON COLUMN public.topics.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.topics.description IS 'الوصف';

COMMENT ON COLUMN public.topics.parent_id IS 'الموضوع الأب';

COMMENT ON COLUMN public.topics.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.topics.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.topics.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.topics.path IS 'المسار الهرمي';

COMMENT ON COLUMN public.topics.canonical_urn IS 'المعرف الكوني';
COMMENT ON COLUMN public.topics.metadata IS 'البيانات الوصفية';
COMMENT ON COLUMN public.topics.created_by IS 'أنشئ بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
