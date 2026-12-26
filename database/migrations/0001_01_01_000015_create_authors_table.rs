// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.authors_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.authors (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    full_name character varying(500) NOT NULL,
    famous_name character varying(255) NOT NULL,
    kunya character varying(100),
    laqab character varying(100),
    nisba character varying(255),
    slug character varying(255) NOT NULL,
    birth_hijri_year integer,
    death_hijri_year integer,
    birth_gregorian_year integer,
    death_gregorian_year integer,
    century_hijri smallint,
    madhab character varying(100),
    original_region character varying(255),
    bio text,
    viaf_id character varying(50),
    wikidata_id character varying(50),
    is_verified boolean DEFAULT false NOT NULL,
    avatar_path character varying(1000),
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    is_classical boolean DEFAULT true NOT NULL,
    created_by uuid,
    views_count integer DEFAULT 0 NOT NULL,
    CONSTRAINT chk_authors_century CHECK (((century_hijri IS NULL) OR ((century_hijri >= 1) AND (century_hijri <= 15))))
);

ALTER SEQUENCE public.authors_serial_number_seq OWNED BY public.authors.serial_number;

ALTER TABLE ONLY public.authors ALTER COLUMN serial_number SET DEFAULT nextval('public.authors_serial_number_seq'::regclass);

ALTER TABLE ONLY public.authors
    ADD CONSTRAINT authors_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.authors
    ADD CONSTRAINT authors_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.authors
    ADD CONSTRAINT authors_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.authors
    ADD CONSTRAINT authors_slug_unique UNIQUE (slug);

CREATE INDEX idx_authors_canonical_urn ON public.authors USING btree (canonical_urn);

CREATE INDEX idx_authors_century ON public.authors USING btree (century_hijri);

CREATE INDEX idx_authors_death_hijri ON public.authors USING btree (death_hijri_year);

CREATE INDEX idx_authors_famous_name ON public.authors USING btree (famous_name);

CREATE INDEX idx_authors_madhab ON public.authors USING btree (madhab);

CREATE INDEX idx_authors_metadata_gin ON public.authors USING gin (metadata);

CREATE INDEX idx_authors_viaf ON public.authors USING btree (viaf_id);

ALTER TABLE ONLY public.authors
    ADD CONSTRAINT authors_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

COMMENT ON TABLE public.authors IS 'الأعلام';

COMMENT ON COLUMN public.authors.id IS 'المعرّف';

COMMENT ON COLUMN public.authors.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.authors.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.authors.full_name IS 'الاسم والنسب';

COMMENT ON COLUMN public.authors.famous_name IS 'الاسم المشهور';

COMMENT ON COLUMN public.authors.kunya IS 'الكنية';

COMMENT ON COLUMN public.authors.laqab IS 'اللقب';

COMMENT ON COLUMN public.authors.nisba IS 'النسبة';

COMMENT ON COLUMN public.authors.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.authors.birth_hijri_year IS 'سنة الولادة';

COMMENT ON COLUMN public.authors.death_hijri_year IS 'سنة الوفاة';

COMMENT ON COLUMN public.authors.birth_gregorian_year IS 'سنة الولادة';

COMMENT ON COLUMN public.authors.death_gregorian_year IS 'سنة الوفاة';

COMMENT ON COLUMN public.authors.century_hijri IS 'القرن الهجري';

COMMENT ON COLUMN public.authors.madhab IS 'المذهب الفقهي';

COMMENT ON COLUMN public.authors.original_region IS 'الإقليم';

COMMENT ON COLUMN public.authors.bio IS 'الترجمة';

COMMENT ON COLUMN public.authors.viaf_id IS 'المعرف الدولي';

COMMENT ON COLUMN public.authors.wikidata_id IS 'المعرف العالمي';

COMMENT ON COLUMN public.authors.is_verified IS 'الضبط الاستنادي';

COMMENT ON COLUMN public.authors.avatar_path IS 'مسار الصورة';

COMMENT ON COLUMN public.authors.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.authors.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.authors.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.authors.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.authors.is_classical IS 'مؤلف تراثي';
COMMENT ON COLUMN public.authors.created_by IS 'أنشئ بواسطة';
COMMENT ON COLUMN public.authors.views_count IS 'عدد المشاهدات';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
