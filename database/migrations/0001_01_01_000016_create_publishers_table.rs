// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.publishers_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.publishers (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    country_code character varying(3),
    city character varying(100),
    website_url character varying(500),
    establishment_year integer,
    is_academic boolean DEFAULT false NOT NULL,
    logo_path character varying(1000),
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    address text,
    email character varying(255),
    phone character varying(50),
    created_by uuid
);

ALTER SEQUENCE public.publishers_serial_number_seq OWNED BY public.publishers.serial_number;

ALTER TABLE ONLY public.publishers ALTER COLUMN serial_number SET DEFAULT nextval('public.publishers_serial_number_seq'::regclass);

ALTER TABLE ONLY public.publishers
    ADD CONSTRAINT publishers_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.publishers
    ADD CONSTRAINT publishers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.publishers
    ADD CONSTRAINT publishers_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.publishers
    ADD CONSTRAINT publishers_slug_unique UNIQUE (slug);

CREATE INDEX idx_publishers_country ON public.publishers USING btree (country_code);

CREATE INDEX idx_publishers_metadata_gin ON public.publishers USING gin (metadata);

CREATE INDEX idx_publishers_slug ON public.publishers USING btree (slug);

ALTER TABLE ONLY public.publishers
    ADD CONSTRAINT publishers_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

COMMENT ON TABLE public.publishers IS 'دور النشر';

COMMENT ON COLUMN public.publishers.id IS 'المعرّف';

COMMENT ON COLUMN public.publishers.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.publishers.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.publishers.name IS 'اسم الدار';

COMMENT ON COLUMN public.publishers.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.publishers.country_code IS 'كود الدولة';

COMMENT ON COLUMN public.publishers.city IS 'المدينة';

COMMENT ON COLUMN public.publishers.website_url IS 'الموقع الإلكتروني';

COMMENT ON COLUMN public.publishers.establishment_year IS 'سنة التأسيس';

COMMENT ON COLUMN public.publishers.is_academic IS 'دار نشر';

COMMENT ON COLUMN public.publishers.logo_path IS 'مسار الشعار';

COMMENT ON COLUMN public.publishers.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.publishers.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.publishers.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.publishers.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.publishers.address IS 'العنوان';
COMMENT ON COLUMN public.publishers.email IS 'البريد الإلكتروني';
COMMENT ON COLUMN public.publishers.phone IS 'الهاتف';
COMMENT ON COLUMN public.publishers.created_by IS 'أنشئ بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
