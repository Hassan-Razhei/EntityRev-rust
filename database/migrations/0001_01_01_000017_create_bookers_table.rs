// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.bookers_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.bookers (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    name character varying(255) NOT NULL,
    full_name character varying(500),
    slug character varying(255) NOT NULL,
    type character varying(50) DEFAULT 'person'::character varying NOT NULL,
    death_hijri_year integer,
    country character varying(100),
    bio text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    era character varying(100),
    city character varying(100),
    created_by uuid,
    CONSTRAINT chk_bookers_type CHECK (((type)::text = ANY ((ARRAY['person'::character varying, 'organization'::character varying, 'committee'::character varying, 'academy'::character varying])::text[])))
);

ALTER SEQUENCE public.bookers_serial_number_seq OWNED BY public.bookers.serial_number;

ALTER TABLE ONLY public.bookers ALTER COLUMN serial_number SET DEFAULT nextval('public.bookers_serial_number_seq'::regclass);

ALTER TABLE ONLY public.bookers
    ADD CONSTRAINT bookers_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.bookers
    ADD CONSTRAINT bookers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.bookers
    ADD CONSTRAINT bookers_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.bookers
    ADD CONSTRAINT bookers_slug_unique UNIQUE (slug);

CREATE INDEX idx_bookers_metadata_gin ON public.bookers USING gin (metadata);

CREATE INDEX idx_bookers_slug ON public.bookers USING btree (slug);

CREATE INDEX idx_bookers_type ON public.bookers USING btree (type);

ALTER TABLE ONLY public.bookers
    ADD CONSTRAINT bookers_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

COMMENT ON TABLE public.bookers IS 'المحققون';

COMMENT ON COLUMN public.bookers.id IS 'المعرّف';

COMMENT ON COLUMN public.bookers.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.bookers.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.bookers.name IS 'الاسم';

COMMENT ON COLUMN public.bookers.full_name IS 'الاسم الكامل';

COMMENT ON COLUMN public.bookers.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.bookers.type IS 'نوع المساهم';

COMMENT ON COLUMN public.bookers.death_hijri_year IS 'سنة الوفاة';

COMMENT ON COLUMN public.bookers.country IS 'الدولة';

COMMENT ON COLUMN public.bookers.bio IS 'الترجمة';

COMMENT ON COLUMN public.bookers.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.bookers.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.bookers.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.bookers.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.bookers.era IS 'العصر';
COMMENT ON COLUMN public.bookers.city IS 'المدينة';
COMMENT ON COLUMN public.bookers.created_by IS 'أنشئ بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
