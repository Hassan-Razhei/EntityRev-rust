// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.versions (
    id uuid NOT NULL,
    canonical_urn character varying(255),
    versionable_type character varying(50) NOT NULL,
    versionable_id uuid NOT NULL,
    title character varying(500),
    edition_number integer DEFAULT 1 NOT NULL,
    edition_hijri_year integer,
    edition_gregorian_year integer,
    is_default boolean DEFAULT false NOT NULL,
    publisher_id uuid,
    language_id uuid,
    shelf_id uuid,
    investigator_name character varying(255),
    file_path character varying(1000),
    cover_path character varying(1000),
    format character varying(20) DEFAULT 'pdf'::character varying NOT NULL,
    file_size_bytes bigint DEFAULT '0'::bigint NOT NULL,
    checksum_sha256 character(64),
    isbn character varying(20),
    pages_count integer,
    volumes_count integer DEFAULT 1 NOT NULL,
    ocr_status character varying(30) DEFAULT 'none'::character varying NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    edition_type character varying(50) DEFAULT 'critical'::character varying NOT NULL,
    publication_place character varying(255),
    barcode character varying(100),
    call_number character varying(100),
    copies_count integer DEFAULT 1 NOT NULL,
    notes text,
    created_by uuid,
    CONSTRAINT chk_versions_ocr CHECK (((ocr_status)::text = ANY ((ARRAY['none'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'verified'::character varying])::text[]))),
    CONSTRAINT chk_versions_type CHECK (((versionable_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying])::text[])))
);

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_language_id_foreign FOREIGN KEY (language_id) REFERENCES public.languages(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_publisher_id_foreign FOREIGN KEY (publisher_id) REFERENCES public.publishers(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_shelf_id_foreign FOREIGN KEY (shelf_id) REFERENCES public.shelves(id) ON DELETE SET NULL;

CREATE INDEX idx_versions_default ON public.versions USING btree (versionable_id, is_default) WHERE (is_default IS TRUE);

CREATE INDEX idx_versions_entity ON public.versions USING btree (versionable_type, versionable_id);

CREATE INDEX idx_versions_isbn ON public.versions USING btree (isbn) WHERE (isbn IS NOT NULL);

CREATE INDEX idx_versions_publisher ON public.versions USING btree (publisher_id);

CREATE UNIQUE INDEX uniq_versions_default ON public.versions USING btree (versionable_type, versionable_id) WHERE (is_default IS TRUE);

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_barcode_key UNIQUE (barcode);

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

COMMENT ON TABLE public.versions IS 'الطبعات';

COMMENT ON COLUMN public.versions.id IS 'المعرّف';

COMMENT ON COLUMN public.versions.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.versions.versionable_type IS 'نوع الأصل';

COMMENT ON COLUMN public.versions.versionable_id IS 'معرف الأصل';

COMMENT ON COLUMN public.versions.title IS 'عنوان الطبعة';

COMMENT ON COLUMN public.versions.edition_number IS 'رقم الطبعة';

COMMENT ON COLUMN public.versions.edition_hijri_year IS 'سنة الطبعة';

COMMENT ON COLUMN public.versions.edition_gregorian_year IS 'سنة الطبعة';

COMMENT ON COLUMN public.versions.is_default IS 'الطبعة المعتمدة';

COMMENT ON COLUMN public.versions.investigator_name IS 'كاش سريع';

COMMENT ON COLUMN public.versions.file_path IS 'مسار الملف';

COMMENT ON COLUMN public.versions.cover_path IS 'مسار الغلاف';

COMMENT ON COLUMN public.versions.format IS 'صيغة الملف';

COMMENT ON COLUMN public.versions.file_size_bytes IS 'حجم الملف';

COMMENT ON COLUMN public.versions.checksum_sha256 IS 'بصمة المحتوى';

COMMENT ON COLUMN public.versions.isbn IS 'الرقم الدولي';

COMMENT ON COLUMN public.versions.pages_count IS 'عدد الصفحات';

COMMENT ON COLUMN public.versions.volumes_count IS 'عدد المجلدات';

COMMENT ON COLUMN public.versions.ocr_status IS 'حالة التعرف';

COMMENT ON COLUMN public.versions.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.versions.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.versions.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.versions.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.versions.edition_type IS 'نوع الطبعة';
COMMENT ON COLUMN public.versions.publication_place IS 'مكان النشر';
COMMENT ON COLUMN public.versions.barcode IS 'الباركود';
COMMENT ON COLUMN public.versions.call_number IS 'رقم الاستدعاء';
COMMENT ON COLUMN public.versions.copies_count IS 'عدد النسخ';
COMMENT ON COLUMN public.versions.notes IS 'ملاحظات';
COMMENT ON COLUMN public.versions.created_by IS 'أنشئ بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
