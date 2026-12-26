// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.categories_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.categories (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    description text,
    parent_id uuid,
    depth smallint DEFAULT '0'::smallint NOT NULL,
    order_index integer DEFAULT 0 NOT NULL,
    icon character varying(100),
    color character varying(50),
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    path public.ltree,
    canonical_urn character varying(255),
    is_active boolean DEFAULT true NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid
);

ALTER SEQUENCE public.categories_serial_number_seq OWNED BY public.categories.serial_number;

ALTER TABLE ONLY public.categories ALTER COLUMN serial_number SET DEFAULT nextval('public.categories_serial_number_seq'::regclass);

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_slug_unique UNIQUE (slug);

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_parent_id_foreign FOREIGN KEY (parent_id) REFERENCES public.categories(id) ON DELETE CASCADE;

CREATE INDEX idx_categories_deleted_at ON public.categories USING btree (deleted_at);

CREATE INDEX idx_categories_order ON public.categories USING btree (parent_id, order_index);

CREATE INDEX idx_categories_parent ON public.categories USING btree (parent_id);

CREATE INDEX idx_categories_path_gist ON public.categories USING gist (path);

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_canonical_urn_key UNIQUE (canonical_urn);

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_categories_metadata_gin ON public.categories USING gin (metadata);

COMMENT ON TABLE public.categories IS 'شجرة التصنيف';

COMMENT ON COLUMN public.categories.id IS 'المعرّف';

COMMENT ON COLUMN public.categories.serial_number IS 'المعرّف التسلسلي';

COMMENT ON COLUMN public.categories.name IS 'الاسم';

COMMENT ON COLUMN public.categories.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.categories.description IS 'الوصف';

COMMENT ON COLUMN public.categories.parent_id IS 'التصنيف الأب';

COMMENT ON COLUMN public.categories.depth IS 'عمق التصنيف';

COMMENT ON COLUMN public.categories.order_index IS 'ترتيب الظهور';

COMMENT ON COLUMN public.categories.icon IS 'أيقونة التصنيف';

COMMENT ON COLUMN public.categories.color IS 'شفرة اللون';

COMMENT ON COLUMN public.categories.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.categories.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.categories.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.categories.path IS 'المسار الطوبولوجي';

COMMENT ON COLUMN public.categories.canonical_urn IS 'المعرف الكوني';
COMMENT ON COLUMN public.categories.is_active IS 'حالة التفعيل';
COMMENT ON COLUMN public.categories.metadata IS 'البيانات الوصفية';
COMMENT ON COLUMN public.categories.created_by IS 'أنشئ بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
