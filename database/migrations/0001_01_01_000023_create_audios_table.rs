// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.audios_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.audios (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    title character varying(500) NOT NULL,
    subtitle character varying(500),
    slug character varying(255) NOT NULL,
    event_code character varying(50),
    copy_symbol character varying(20),
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    is_restricted boolean DEFAULT false NOT NULL,
    content_type character varying(50) DEFAULT 'lecture'::character varying NOT NULL,
    speaker character varying(255),
    series_id uuid,
    episode_number integer,
    event_name character varying(255),
    recording_date date,
    recording_hijri_year integer,
    recording_location character varying(255),
    recording_city character varying(100),
    recording_country character varying(100),
    duration_ms bigint DEFAULT '0'::bigint NOT NULL,
    file_path character varying(1000),
    cover_path character varying(1000),
    stream_url character varying(1000),
    external_id character varying(255),
    file_size_bytes bigint DEFAULT '0'::bigint NOT NULL,
    format character varying(20) DEFAULT 'mp3'::character varying NOT NULL,
    bitrate integer,
    sample_rate integer,
    channels character varying(20) DEFAULT 'mono'::character varying NOT NULL,
    file_checksum character(64),
    waveform_data jsonb,
    transcription_status character varying(30) DEFAULT 'not_started'::character varying NOT NULL,
    transcriber_id uuid,
    transcription_completed_at timestamp(6) with time zone,
    segments_count integer DEFAULT 0 NOT NULL,
    book_id uuid,
    language_id uuid,
    abstract text,
    description text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    license_type character varying(50) DEFAULT 'public_domain'::character varying NOT NULL,
    copyright_status character varying(50) DEFAULT 'unknown'::character varying NOT NULL,
    created_by uuid,
    is_featured boolean DEFAULT false NOT NULL,
    views_count integer DEFAULT 0 NOT NULL,
    plays_count integer DEFAULT 0 NOT NULL,
    downloads_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    base_audio_id uuid,
    keep_priority smallint DEFAULT 1 NOT NULL,
    file_last_modified_at timestamp(6) with time zone,
    folder character varying(1000),
    CONSTRAINT chk_audios_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'transcribed'::character varying, 'verified'::character varying, 'revised'::character varying, 'curriculum'::character varying, 'published'::character varying])::text[]))),
    CONSTRAINT chk_audios_transcription CHECK (((transcription_status)::text = ANY ((ARRAY['not_started'::character varying, 'in_progress'::character varying, 'reviewed'::character varying, 'final'::character varying])::text[])))
);

ALTER SEQUENCE public.audios_serial_number_seq OWNED BY public.audios.serial_number;

ALTER TABLE ONLY public.audios ALTER COLUMN serial_number SET DEFAULT nextval('public.audios_serial_number_seq'::regclass);

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_slug_unique UNIQUE (slug);

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_book_id_foreign FOREIGN KEY (book_id) REFERENCES public.books(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_language_id_foreign FOREIGN KEY (language_id) REFERENCES public.languages(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_series_id_foreign FOREIGN KEY (series_id) REFERENCES public.series(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_transcriber_id_foreign FOREIGN KEY (transcriber_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_base_audio_id_fkey FOREIGN KEY (base_audio_id) REFERENCES public.audios(id) ON DELETE SET NULL;

CREATE INDEX idx_audios_base_audio_id ON public.audios USING btree (base_audio_id);

CREATE INDEX idx_audios_book_status ON public.audios USING btree (book_id, status);

CREATE INDEX idx_audios_keep_priority ON public.audios USING btree (keep_priority);

CREATE INDEX idx_audios_canonical_urn ON public.audios USING btree (canonical_urn);

CREATE INDEX idx_audios_content_status ON public.audios USING btree (content_type, status);

CREATE INDEX idx_audios_external_id ON public.audios USING btree (external_id);

CREATE INDEX idx_audios_is_restricted ON public.audios USING btree (status, id) WHERE (is_restricted = true);

CREATE INDEX idx_audios_metadata_gin ON public.audios USING gin (metadata);

CREATE INDEX idx_audios_series_episode ON public.audios USING btree (series_id, episode_number);

CREATE INDEX idx_audios_year_status ON public.audios USING btree (recording_hijri_year, status);

CREATE UNIQUE INDEX uq_audios_event_copy_symbol ON public.audios USING btree (event_code, copy_symbol);

COMMENT ON TABLE public.audios IS 'الصوتيات';

COMMENT ON COLUMN public.audios.id IS 'المعرّف';

COMMENT ON COLUMN public.audios.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.audios.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.audios.title IS 'اسم الملف';

COMMENT ON COLUMN public.audios.subtitle IS 'العنوان الفرعي';

COMMENT ON COLUMN public.audios.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.audios.event_code IS 'رمز الحدث';

COMMENT ON COLUMN public.audios.copy_symbol IS 'رمز التسجيل';

COMMENT ON COLUMN public.audios.status IS 'حالة التسجيل';

COMMENT ON COLUMN public.audios.is_restricted IS 'الكيان مقيد ويحتاج صلاحية استعراض خاصة';

COMMENT ON COLUMN public.audios.content_type IS 'نوع المحتوى';

COMMENT ON COLUMN public.audios.speaker IS 'المتحدث';

COMMENT ON COLUMN public.audios.episode_number IS 'رقم الحلقة';

COMMENT ON COLUMN public.audios.event_name IS 'اسم الفعالية';

COMMENT ON COLUMN public.audios.recording_date IS 'تاريخ التسجيل';

COMMENT ON COLUMN public.audios.recording_hijri_year IS 'سنة التسجيل';

COMMENT ON COLUMN public.audios.recording_location IS 'مكان التسجيل';

COMMENT ON COLUMN public.audios.recording_city IS 'مدينة التسجيل';

COMMENT ON COLUMN public.audios.recording_country IS 'دولة التسجيل';

COMMENT ON COLUMN public.audios.duration_ms IS 'المدة';

COMMENT ON COLUMN public.audios.file_path IS 'مسار الملف';

COMMENT ON COLUMN public.audios.cover_path IS 'مسار الغلاف';

COMMENT ON COLUMN public.audios.stream_url IS 'رابط البث';

COMMENT ON COLUMN public.audios.external_id IS 'معرّف المنصة';

COMMENT ON COLUMN public.audios.file_size_bytes IS 'حجم الملف';

COMMENT ON COLUMN public.audios.format IS 'صيغة الملف';

COMMENT ON COLUMN public.audios.bitrate IS 'معدل البت';

COMMENT ON COLUMN public.audios.sample_rate IS 'معدل العينات';

COMMENT ON COLUMN public.audios.channels IS 'عدد القنوات';

COMMENT ON COLUMN public.audios.file_checksum IS 'بصمة الملف';

COMMENT ON COLUMN public.audios.waveform_data IS 'القمم الترددية';

COMMENT ON COLUMN public.audios.transcription_status IS 'حالة التفريغ';

COMMENT ON COLUMN public.audios.transcription_completed_at IS 'اكتمال التفريغ';

COMMENT ON COLUMN public.audios.segments_count IS 'عدد المقاطع';

COMMENT ON COLUMN public.audios.abstract IS 'المستخلص';

COMMENT ON COLUMN public.audios.description IS 'الوصف';

COMMENT ON COLUMN public.audios.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.audios.license_type IS 'نوع الترخيص';

COMMENT ON COLUMN public.audios.copyright_status IS 'حالة حقوق';

COMMENT ON COLUMN public.audios.is_featured IS 'التسجيل مميز';

COMMENT ON COLUMN public.audios.views_count IS 'عدد المشاهدات';

COMMENT ON COLUMN public.audios.plays_count IS 'عدد الاستماعات';

COMMENT ON COLUMN public.audios.downloads_count IS 'عدد التنزيلات';

COMMENT ON COLUMN public.audios.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.audios.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.audios.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.audios.base_audio_id IS 'التسجيل الأصل المعتمد';

COMMENT ON COLUMN public.audios.keep_priority IS 'أولوية البقاء والاعتماد عند تكرار التسجيل';

COMMENT ON COLUMN public.audios.file_last_modified_at IS 'تاريخ آخر تعديل لملف الميديا في نظام الملفات الأصلي';

COMMENT ON COLUMN public.audios.folder IS 'مسار المجلد الحاضن في المصدر';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
