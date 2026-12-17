// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.books_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.books (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    title character varying(500) NOT NULL,
    subtitle character varying(500),
    original_title character varying(500),
    slug character varying(255) NOT NULL,
    isbn character varying(20),
    author character varying(255),
    author_death_hijri_year integer,
    volumes_count integer DEFAULT 1 NOT NULL,
    pages_count integer DEFAULT 0 NOT NULL,
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    is_restricted boolean DEFAULT false NOT NULL,
    original_language_id uuid,
    translation_language_id uuid,
    ddc_number character varying(50),
    lc_classification character varying(50),
    abstract text,
    description text,
    cover_path character varying(1000),
    file_path character varying(1000),
    license_type character varying(50) DEFAULT 'public_domain'::character varying NOT NULL,
    copyright_status character varying(50) DEFAULT 'unknown'::character varying NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    reviewed_by uuid,
    reviewed_at timestamp(6) with time zone,
    is_featured boolean DEFAULT false NOT NULL,
    views_count integer DEFAULT 0 NOT NULL,
    citations_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_books_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'transcribed'::character varying, 'verified'::character varying, 'revised'::character varying, 'curriculum'::character varying, 'scholarly'::character varying, 'published'::character varying])::text[])))
);

ALTER SEQUENCE public.books_serial_number_seq OWNED BY public.books.serial_number;

ALTER TABLE ONLY public.books ALTER COLUMN serial_number SET DEFAULT nextval('public.books_serial_number_seq'::regclass);

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_isbn_unique UNIQUE (isbn);

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_slug_unique UNIQUE (slug);

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_original_language_id_foreign FOREIGN KEY (original_language_id) REFERENCES public.languages(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_reviewed_by_foreign FOREIGN KEY (reviewed_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_translation_language_id_foreign FOREIGN KEY (translation_language_id) REFERENCES public.languages(id) ON DELETE SET NULL;

CREATE INDEX idx_books_author_death_year ON public.books USING btree (author_death_hijri_year);

CREATE INDEX idx_books_canonical_urn ON public.books USING btree (canonical_urn);

CREATE INDEX idx_books_created_at ON public.books USING btree (created_at);

CREATE INDEX idx_books_is_restricted ON public.books USING btree (status, id) WHERE (is_restricted = true);

CREATE INDEX idx_books_language_status ON public.books USING btree (original_language_id, status);

CREATE INDEX idx_books_metadata_gin ON public.books USING gin (metadata);

CREATE INDEX idx_books_status_featured ON public.books USING btree (status, is_featured);

COMMENT ON TABLE public.books IS 'المصنفات';

COMMENT ON COLUMN public.books.id IS 'المعرّف';

COMMENT ON COLUMN public.books.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.books.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.books.title IS 'العنوان';

COMMENT ON COLUMN public.books.subtitle IS 'العنوان الفرعي';

COMMENT ON COLUMN public.books.original_title IS 'العنوان الأصلي';

COMMENT ON COLUMN public.books.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.books.isbn IS 'الرقم الدولي';

COMMENT ON COLUMN public.books.author IS 'كاش نصي';

COMMENT ON COLUMN public.books.author_death_hijri_year IS 'سنة الوفاة';

COMMENT ON COLUMN public.books.volumes_count IS 'عدد المجلدات';

COMMENT ON COLUMN public.books.pages_count IS 'عدد الصفحات';

COMMENT ON COLUMN public.books.status IS 'حالة المصنف';

COMMENT ON COLUMN public.books.is_restricted IS 'الكيان مقيد ويحتاج صلاحية استعراض خاصة';

COMMENT ON COLUMN public.books.ddc_number IS 'رقم تصنيف';

COMMENT ON COLUMN public.books.lc_classification IS 'تصنيف مكتبة';

COMMENT ON COLUMN public.books.abstract IS 'المستخلص العلمي';

COMMENT ON COLUMN public.books.description IS 'الوصف';

COMMENT ON COLUMN public.books.cover_path IS 'مسار الغلاف';

COMMENT ON COLUMN public.books.file_path IS 'مسار الملف';

COMMENT ON COLUMN public.books.license_type IS 'نوع الترخيص';

COMMENT ON COLUMN public.books.copyright_status IS 'حالة حقوق';

COMMENT ON COLUMN public.books.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.books.reviewed_at IS 'تاريخ المراجعة';

COMMENT ON COLUMN public.books.is_featured IS 'المصنف مميز';

COMMENT ON COLUMN public.books.views_count IS 'عدد المشاهدات';

COMMENT ON COLUMN public.books.citations_count IS 'عدد الاستشهادات';

COMMENT ON COLUMN public.books.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.books.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.books.deleted_at IS 'ختم الحذف';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
