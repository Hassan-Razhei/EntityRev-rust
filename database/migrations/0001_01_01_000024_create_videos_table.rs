// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.videos_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.videos (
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
    season_number integer,
    episode_number integer,
    event_name character varying(255),
    recording_date date,
    recording_hijri_year integer,
    recording_location character varying(255),
    recording_city character varying(100),
    recording_country character varying(100),
    duration_ms bigint DEFAULT '0'::bigint NOT NULL,
    resolution character varying(20),
    width_pixels integer,
    height_pixels integer,
    frame_rate numeric(5,2),
    format character varying(20) DEFAULT 'mp4'::character varying NOT NULL,
    video_codec character varying(50),
    audio_codec character varying(50),
    bitrate integer,
    file_size_bytes bigint DEFAULT '0'::bigint NOT NULL,
    file_checksum character(64),
    stream_url character varying(1000),
    external_id character varying(255),
    file_path character varying(1000),
    cover_path character varying(1000),
    thumbnail_path character varying(1000),
    scenes_count integer DEFAULT 0 NOT NULL,
    slides_count integer DEFAULT 0 NOT NULL,
    segments_count integer DEFAULT 0 NOT NULL,
    transcription_status character varying(30) DEFAULT 'not_started'::character varying NOT NULL,
    transcriber_id uuid,
    transcription_completed_at timestamp(6) with time zone,
    audio_id uuid,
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
    base_video_id uuid,
    keep_priority smallint DEFAULT 1 NOT NULL,
    file_last_modified_at timestamp(6) with time zone,
    folder character varying(1000),
    animated_preview_path character varying(1000),
    CONSTRAINT chk_videos_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'transcribed'::character varying, 'verified'::character varying, 'revised'::character varying, 'curriculum'::character varying, 'published'::character varying])::text[]))),
    CONSTRAINT chk_videos_transcription CHECK (((transcription_status)::text = ANY ((ARRAY['not_started'::character varying, 'in_progress'::character varying, 'reviewed'::character varying, 'final'::character varying])::text[])))
);

ALTER SEQUENCE public.videos_serial_number_seq OWNED BY public.videos.serial_number;

ALTER TABLE ONLY public.videos ALTER COLUMN serial_number SET DEFAULT nextval('public.videos_serial_number_seq'::regclass);

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_serial_number_unique UNIQUE (serial_number);

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_slug_unique UNIQUE (slug);

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_audio_id_foreign FOREIGN KEY (audio_id) REFERENCES public.audios(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_book_id_foreign FOREIGN KEY (book_id) REFERENCES public.books(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_language_id_foreign FOREIGN KEY (language_id) REFERENCES public.languages(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_series_id_foreign FOREIGN KEY (series_id) REFERENCES public.series(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_transcriber_id_foreign FOREIGN KEY (transcriber_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_base_video_id_fkey FOREIGN KEY (base_video_id) REFERENCES public.videos(id) ON DELETE SET NULL;

CREATE INDEX idx_videos_audio_status ON public.videos USING btree (audio_id, status);

CREATE INDEX idx_videos_base_video_id ON public.videos USING btree (base_video_id);

CREATE INDEX idx_videos_keep_priority ON public.videos USING btree (keep_priority);

CREATE INDEX idx_videos_book_status ON public.videos USING btree (book_id, status);

CREATE INDEX idx_videos_canonical_urn ON public.videos USING btree (canonical_urn);

CREATE INDEX idx_videos_content_status ON public.videos USING btree (content_type, status);

CREATE INDEX idx_videos_external_id ON public.videos USING btree (external_id);

CREATE INDEX idx_videos_is_restricted ON public.videos USING btree (status, id) WHERE (is_restricted = true);

CREATE INDEX idx_videos_metadata_gin ON public.videos USING gin (metadata);

CREATE INDEX idx_videos_series_season_ep ON public.videos USING btree (series_id, season_number, episode_number);

CREATE INDEX idx_videos_year_status ON public.videos USING btree (recording_hijri_year, status);

CREATE UNIQUE INDEX uq_videos_event_copy_symbol ON public.videos USING btree (event_code, copy_symbol);

COMMENT ON TABLE public.videos IS 'المرئيات';

COMMENT ON COLUMN public.videos.id IS 'المعرّف';

COMMENT ON COLUMN public.videos.serial_number IS 'الرقم التسلسلي';

COMMENT ON COLUMN public.videos.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.videos.title IS 'اسم الملف';

COMMENT ON COLUMN public.videos.subtitle IS 'العنوان الفرعي';

COMMENT ON COLUMN public.videos.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.videos.event_code IS 'رمز الحدث';

COMMENT ON COLUMN public.videos.copy_symbol IS 'رمز التسجيل';

COMMENT ON COLUMN public.videos.status IS 'حالة التسجيل';

COMMENT ON COLUMN public.videos.is_restricted IS 'الكيان مقيد ويحتاج صلاحية استعراض خاصة';

COMMENT ON COLUMN public.videos.content_type IS 'نوع المحتوى';

COMMENT ON COLUMN public.videos.speaker IS 'المتحدث';

COMMENT ON COLUMN public.videos.season_number IS 'رقم الموسم';

COMMENT ON COLUMN public.videos.episode_number IS 'رقم الحلقة';

COMMENT ON COLUMN public.videos.event_name IS 'اسم الفعالية';

COMMENT ON COLUMN public.videos.recording_date IS 'تاريخ التسجيل';

COMMENT ON COLUMN public.videos.recording_hijri_year IS 'سنة التسجيل';

COMMENT ON COLUMN public.videos.recording_location IS 'مكان التسجيل';

COMMENT ON COLUMN public.videos.recording_city IS 'مدينة التسجيل';

COMMENT ON COLUMN public.videos.recording_country IS 'دولة التسجيل';

COMMENT ON COLUMN public.videos.duration_ms IS 'المدة';

COMMENT ON COLUMN public.videos.resolution IS 'دقة العرض';

COMMENT ON COLUMN public.videos.width_pixels IS 'العرض';

COMMENT ON COLUMN public.videos.height_pixels IS 'الارتفاع';

COMMENT ON COLUMN public.videos.frame_rate IS 'معدل الإطارات';

COMMENT ON COLUMN public.videos.format IS 'صيغة الملف';

COMMENT ON COLUMN public.videos.video_codec IS 'ترميز الفيديو';

COMMENT ON COLUMN public.videos.audio_codec IS 'ترميز الصوت';

COMMENT ON COLUMN public.videos.bitrate IS 'معدل البت';

COMMENT ON COLUMN public.videos.file_size_bytes IS 'حجم الملف';

COMMENT ON COLUMN public.videos.file_checksum IS 'بصمة الملف';

COMMENT ON COLUMN public.videos.stream_url IS 'رابط البث';

COMMENT ON COLUMN public.videos.external_id IS 'معرّف المنصة';

COMMENT ON COLUMN public.videos.file_path IS 'مسار الملف';

COMMENT ON COLUMN public.videos.cover_path IS 'مسار الغلاف';

COMMENT ON COLUMN public.videos.thumbnail_path IS 'مسار الصورة';

COMMENT ON COLUMN public.videos.scenes_count IS 'عدد المشاهد';

COMMENT ON COLUMN public.videos.slides_count IS 'عدد الشرائح';

COMMENT ON COLUMN public.videos.segments_count IS 'عدد المقاطع';

COMMENT ON COLUMN public.videos.transcription_status IS 'حالة التفريغ';

COMMENT ON COLUMN public.videos.transcription_completed_at IS 'اكتمال التفريغ';

COMMENT ON COLUMN public.videos.abstract IS 'المستخلص';

COMMENT ON COLUMN public.videos.description IS 'الوصف';

COMMENT ON COLUMN public.videos.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.videos.license_type IS 'نوع الترخيص';

COMMENT ON COLUMN public.videos.copyright_status IS 'حالة حقوق';

COMMENT ON COLUMN public.videos.is_featured IS 'التسجيل مميز';

COMMENT ON COLUMN public.videos.views_count IS 'عدد المشاهدات';

COMMENT ON COLUMN public.videos.plays_count IS 'عدد المشاهدات';

COMMENT ON COLUMN public.videos.downloads_count IS 'عدد التنزيلات';

COMMENT ON COLUMN public.videos.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.videos.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.videos.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.videos.base_video_id IS 'التسجيل الأصل المعتمد';

COMMENT ON COLUMN public.videos.keep_priority IS 'أولوية البقاء والاعتماد عند تكرار التسجيل';

COMMENT ON COLUMN public.videos.file_last_modified_at IS 'تاريخ آخر تعديل لملف الميديا في نظام الملفات الأصلي';

COMMENT ON COLUMN public.videos.folder IS 'مسار المجلد الحاضن في المصدر';

COMMENT ON COLUMN public.videos.animated_preview_path IS 'المعاينة المتحركة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
