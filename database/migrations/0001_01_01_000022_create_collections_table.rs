// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.collections_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.collections (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    user_id uuid,
    name character varying(255) NOT NULL,
    slug character varying(255),
    description text,
    is_public boolean DEFAULT false NOT NULL,
    items_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    canonical_urn character varying(255),
    parent_id uuid,
    cover_path character varying(1000),
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid
);

ALTER SEQUENCE public.collections_serial_number_seq OWNED BY public.collections.serial_number;

ALTER TABLE ONLY public.collections ALTER COLUMN serial_number SET DEFAULT nextval('public.collections_serial_number_seq'::regclass);

ALTER TABLE ONLY public.collections
    ADD CONSTRAINT collections_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.collections
    ADD CONSTRAINT collections_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.collections
    ADD CONSTRAINT collections_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

CREATE INDEX idx_collections_slug ON public.collections USING btree (slug);

CREATE INDEX idx_collections_user ON public.collections USING btree (user_id, is_public);

ALTER TABLE ONLY public.collections
    ADD CONSTRAINT collections_canonical_urn_key UNIQUE (canonical_urn);

ALTER TABLE ONLY public.collections
    ADD CONSTRAINT collections_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.collections(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.collections
    ADD CONSTRAINT collections_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_collections_parent_id ON public.collections USING btree (parent_id);

CREATE INDEX idx_collections_created_by ON public.collections USING btree (created_by);

CREATE INDEX idx_collections_metadata_gin ON public.collections USING gin (metadata);

COMMENT ON TABLE public.collections IS 'المجموعات المختارة';

COMMENT ON COLUMN public.collections.id IS 'المعرّف';

COMMENT ON COLUMN public.collections.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.collections.name IS 'اسم المجموعة';

COMMENT ON COLUMN public.collections.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.collections.description IS 'الوصف';

COMMENT ON COLUMN public.collections.is_public IS 'نوع المجموعة';

COMMENT ON COLUMN public.collections.items_count IS 'عدد المواد';

COMMENT ON COLUMN public.collections.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.collections.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.collections.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.collections.canonical_urn IS 'المعرف الكوني';
COMMENT ON COLUMN public.collections.parent_id IS 'المجموعة الأم';
COMMENT ON COLUMN public.collections.cover_path IS 'مسار الغلاف';
COMMENT ON COLUMN public.collections.metadata IS 'البيانات الوصفية';
COMMENT ON COLUMN public.collections.created_by IS 'أنشئ بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
