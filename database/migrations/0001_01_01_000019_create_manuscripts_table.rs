// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.manuscripts_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.manuscripts (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    title character varying(500) NOT NULL,
    original_title character varying(500),
    slug character varying(255) NOT NULL,
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    is_restricted boolean DEFAULT false NOT NULL,
    work_code character varying(50),
    copy_symbol character varying(20),
    catalog_number character varying(100),
    parts character varying(255),
    book_id uuid,
    base_manuscript_id uuid,
    is_composite boolean DEFAULT false NOT NULL,
    composite_order integer,
    composite_parent_id uuid,
    is_autograph boolean DEFAULT false NOT NULL,
    completeness_status character varying(50) DEFAULT 'complete'::character varying NOT NULL,
    scribe character varying(255),
    copy_date character varying(255),
    copy_hijri_year integer,
    copy_gregorian_year integer,
    century integer,
    script_type character varying(100),
    material_type character varying(100),
    folios_count integer,
    pages_count integer DEFAULT 0 NOT NULL,
    quires_count integer,
    lines_per_page integer,
    width_cm numeric(5,2),
    height_cm numeric(5,2),
    binding_type character varying(100),
    physical_condition character varying(255),
    has_tashkeel boolean DEFAULT false NOT NULL,
    has_gold_illumination boolean DEFAULT false NOT NULL,
    has_marginalia boolean DEFAULT false NOT NULL,
    incipit text,
    explicit text,
    colophon text,
    inscriptions text,
    repository character varying(255),
    shelf_mark character varying(100),
    collection_name character varying(255),
    country character varying(100),
    city character varying(100),
    iiif_manifest_url character varying(1000),
    cover_path character varying(1000),
    file_path character varying(1000),
    images_count integer DEFAULT 0 NOT NULL,
    codicological_records jsonb DEFAULT '{}'::jsonb NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    language_id uuid,
    description text,
    notes text,
    created_by uuid,
    collated_by uuid,
    is_verified boolean DEFAULT false NOT NULL,
    views_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_manuscripts_completeness CHECK (((completeness_status)::text = ANY ((ARRAY['complete'::character varying, 'fragment'::character varying, 'incomplete_beginning'::character varying, 'incomplete_end'::character varying, 'mutilated'::character varying])::text[]))),
    CONSTRAINT chk_manuscripts_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'typeset'::character varying, 'collated'::character varying, 'edited'::character varying, 'published'::character varying])::text[])))
);

ALTER SEQUENCE public.manuscripts_serial_number_seq OWNED BY public.manuscripts.serial_number;

ALTER TABLE ONLY public.manuscripts ALTER COLUMN serial_number SET DEFAULT nextval('public.manuscripts_serial_number_seq'::regclass);

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_slug_unique UNIQUE (slug);

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_base_manuscript_id_foreign FOREIGN KEY (base_manuscript_id) REFERENCES public.manuscripts(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_book_id_foreign FOREIGN KEY (book_id) REFERENCES public.books(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_collated_by_foreign FOREIGN KEY (collated_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_composite_parent_id_foreign FOREIGN KEY (composite_parent_id) REFERENCES public.manuscripts(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_language_id_foreign FOREIGN KEY (language_id) REFERENCES public.languages(id) ON DELETE SET NULL;

CREATE INDEX idx_manuscripts_book_status ON public.manuscripts USING btree (book_id, status);

CREATE INDEX idx_manuscripts_canonical_urn ON public.manuscripts USING btree (canonical_urn);

CREATE INDEX idx_manuscripts_catalog ON public.manuscripts USING btree (catalog_number);

CREATE INDEX idx_manuscripts_century_script ON public.manuscripts USING btree (century, script_type);

CREATE INDEX idx_manuscripts_codicological_gin ON public.manuscripts USING gin (codicological_records);

CREATE INDEX idx_manuscripts_composite ON public.manuscripts USING btree (composite_parent_id, composite_order);

CREATE INDEX idx_manuscripts_is_restricted ON public.manuscripts USING btree (status, id) WHERE (is_restricted = true);

CREATE INDEX idx_manuscripts_metadata_gin ON public.manuscripts USING gin (metadata);

CREATE INDEX idx_manuscripts_repo_shelf ON public.manuscripts USING btree (repository, shelf_mark);

CREATE INDEX idx_manuscripts_year_status ON public.manuscripts USING btree (copy_hijri_year, status);

CREATE UNIQUE INDEX uq_manuscripts_work_copy_symbol ON public.manuscripts USING btree (work_code, copy_symbol);

COMMENT ON TABLE public.manuscripts IS 'النسخ الخطية';

COMMENT ON COLUMN public.manuscripts.id IS 'المعرّف';

COMMENT ON COLUMN public.manuscripts.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.manuscripts.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.manuscripts.title IS 'العنوان';

COMMENT ON COLUMN public.manuscripts.original_title IS 'العنوان الأصلي';

COMMENT ON COLUMN public.manuscripts.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.manuscripts.status IS 'حالة النسخة';

COMMENT ON COLUMN public.manuscripts.is_restricted IS 'الكيان مقيد ويحتاج صلاحية استعراض خاصة';

COMMENT ON COLUMN public.manuscripts.work_code IS 'رمز المصنف';

COMMENT ON COLUMN public.manuscripts.copy_symbol IS 'رمز النسخة';

COMMENT ON COLUMN public.manuscripts.catalog_number IS 'رقم الفهرس';

COMMENT ON COLUMN public.manuscripts.parts IS 'أجزاء النسخة';

COMMENT ON COLUMN public.manuscripts.base_manuscript_id IS 'النسخة الأصل';

COMMENT ON COLUMN public.manuscripts.is_composite IS 'جزء المجموع';

COMMENT ON COLUMN public.manuscripts.composite_order IS 'ترتيب الرسالة';

COMMENT ON COLUMN public.manuscripts.composite_parent_id IS 'المخطوط الأم';

COMMENT ON COLUMN public.manuscripts.is_autograph IS 'نسخة المؤلف';

COMMENT ON COLUMN public.manuscripts.completeness_status IS 'حالة اكتمال';

COMMENT ON COLUMN public.manuscripts.scribe IS 'كاش نصي';

COMMENT ON COLUMN public.manuscripts.copy_date IS 'تاريخ النسخ';

COMMENT ON COLUMN public.manuscripts.copy_hijri_year IS 'سنة النسخ';

COMMENT ON COLUMN public.manuscripts.copy_gregorian_year IS 'سنة النسخ';

COMMENT ON COLUMN public.manuscripts.century IS 'القرن';

COMMENT ON COLUMN public.manuscripts.script_type IS 'نوع الخط';

COMMENT ON COLUMN public.manuscripts.material_type IS 'مادة الورق';

COMMENT ON COLUMN public.manuscripts.folios_count IS 'عدد الأوراق';

COMMENT ON COLUMN public.manuscripts.pages_count IS 'عدد الصفحات';

COMMENT ON COLUMN public.manuscripts.quires_count IS 'عدد الكراريس';

COMMENT ON COLUMN public.manuscripts.lines_per_page IS 'عدد الأسطر';

COMMENT ON COLUMN public.manuscripts.width_cm IS 'العرض';

COMMENT ON COLUMN public.manuscripts.height_cm IS 'الارتفاع';

COMMENT ON COLUMN public.manuscripts.binding_type IS 'نوع التجليد';

COMMENT ON COLUMN public.manuscripts.physical_condition IS 'الحالة الفيزيائية';

COMMENT ON COLUMN public.manuscripts.has_tashkeel IS 'النسخة مشكّلة';

COMMENT ON COLUMN public.manuscripts.has_gold_illumination IS 'النسخة مذهّبة';

COMMENT ON COLUMN public.manuscripts.has_marginalia IS 'حواشي النسخة';

COMMENT ON COLUMN public.manuscripts.incipit IS 'البداية';

COMMENT ON COLUMN public.manuscripts.explicit IS 'النهاية';

COMMENT ON COLUMN public.manuscripts.colophon IS 'خاتمة النساخ';

COMMENT ON COLUMN public.manuscripts.inscriptions IS 'القيود';

COMMENT ON COLUMN public.manuscripts.repository IS 'الخزانة';

COMMENT ON COLUMN public.manuscripts.shelf_mark IS 'علامة الرف';

COMMENT ON COLUMN public.manuscripts.collection_name IS 'اسم المجموعة';

COMMENT ON COLUMN public.manuscripts.country IS 'الدولة';

COMMENT ON COLUMN public.manuscripts.city IS 'المدينة';

COMMENT ON COLUMN public.manuscripts.iiif_manifest_url IS 'رابط البيان';

COMMENT ON COLUMN public.manuscripts.cover_path IS 'مسار الغلاف';

COMMENT ON COLUMN public.manuscripts.file_path IS 'مسار الملف';

COMMENT ON COLUMN public.manuscripts.images_count IS 'عدد الصور';

COMMENT ON COLUMN public.manuscripts.codicological_records IS 'السجلات الكوديكولوجية';

COMMENT ON COLUMN public.manuscripts.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.manuscripts.description IS 'الوصف';

COMMENT ON COLUMN public.manuscripts.notes IS 'الملاحظات';

COMMENT ON COLUMN public.manuscripts.is_verified IS 'النسخة معتمدة';

COMMENT ON COLUMN public.manuscripts.views_count IS 'عدد المشاهدات';

COMMENT ON COLUMN public.manuscripts.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.manuscripts.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.manuscripts.deleted_at IS 'ختم الحذف';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
