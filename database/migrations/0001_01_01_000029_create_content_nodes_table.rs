// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.content_nodes (
    id uuid NOT NULL,
    canonical_urn character varying(255),
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    parent_id uuid,
    depth integer DEFAULT 0 NOT NULL,
    is_leaf boolean DEFAULT false NOT NULL,
    type character varying(50) NOT NULL,
    title character varying(500) NOT NULL,
    slug character varying(255) NOT NULL,
    "order" integer DEFAULT 0 NOT NULL,
    folio_number integer,
    folio_side character varying(5),
    page_number integer,
    start_ms bigint,
    end_ms bigint,
    word_count integer DEFAULT 0 NOT NULL,
    char_count integer DEFAULT 0 NOT NULL,
    reading_time_minutes numeric(5,1) DEFAULT '0'::numeric NOT NULL,
    content_hash character(64),
    content_html text,
    plain_text text,
    content_json jsonb,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    transcription_status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    is_manually_edited boolean DEFAULT false NOT NULL,
    last_editor_id uuid,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    path public.ltree NOT NULL,
    confidence_score numeric(3,2),
    CONSTRAINT chk_book_no_page_row CHECK ((NOT (((entity_type)::text = 'book'::text) AND ((type)::text = 'page'::text)))),
    CONSTRAINT chk_content_node_type CHECK (((((entity_type)::text = 'book'::text) AND ((type)::text = ANY ((ARRAY['sub-book'::character varying, 'volume'::character varying, 'part'::character varying, 'bab'::character varying, 'chapter'::character varying])::text[]))) OR (((entity_type)::text = 'manuscript'::text) AND ((type)::text = ANY ((ARRAY['folio'::character varying, 'page'::character varying])::text[]))) OR (((entity_type)::text = 'audio'::text) AND ((type)::text = 'segment'::text)) OR (((entity_type)::text = 'video'::text) AND ((type)::text = ANY ((ARRAY['segment'::character varying, 'scene'::character varying])::text[]))))),
    CONSTRAINT chk_content_nodes_depth_non_negative CHECK ((depth >= 0)),
    CONSTRAINT chk_content_nodes_path_depth CHECK ((depth = (public.nlevel(path) - 1))),
    CONSTRAINT chk_entity_type CHECK (((entity_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying])::text[]))),
    CONSTRAINT chk_folio_number CHECK (((folio_number IS NULL) OR (folio_number > 0))),
    CONSTRAINT chk_folio_side CHECK (((folio_side IS NULL) OR ((folio_side)::text = ANY ((ARRAY['a'::character varying, 'b'::character varying, 'recto'::character varying, 'verso'::character varying])::text[])))),
    CONSTRAINT chk_no_section_row CHECK (((type)::text <> ALL ((ARRAY['section'::character varying, 'qism'::character varying])::text[]))),
    CONSTRAINT chk_page_number CHECK (((page_number IS NULL) OR (page_number > 0))),
    CONSTRAINT chk_time_range CHECK (((start_ms IS NULL) OR (end_ms IS NULL) OR (start_ms <= end_ms))),
    CONSTRAINT chk_transcription_status CHECK (((transcription_status)::text = ANY ((ARRAY['draft'::character varying, 'in_progress'::character varying, 'transcribed'::character varying, 'verified'::character varying, 'published'::character varying])::text[])))
);

ALTER TABLE ONLY public.content_nodes
    ADD CONSTRAINT content_nodes_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.content_nodes
    ADD CONSTRAINT content_nodes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.content_nodes
    ADD CONSTRAINT content_nodes_last_editor_id_foreign FOREIGN KEY (last_editor_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.content_nodes
    ADD CONSTRAINT content_nodes_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.content_nodes(id) DEFERRABLE INITIALLY DEFERRED;

CREATE INDEX idx_content_nodes_canonical_urn ON public.content_nodes USING btree (canonical_urn);

CREATE INDEX idx_content_nodes_depth ON public.content_nodes USING btree (depth);

CREATE INDEX idx_content_nodes_entity ON public.content_nodes USING btree (entity_type, entity_id);

CREATE INDEX idx_content_nodes_folio ON public.content_nodes USING btree (entity_id, folio_number, folio_side) WHERE (folio_number IS NOT NULL);

CREATE INDEX idx_content_nodes_hash ON public.content_nodes USING btree (content_hash);

CREATE INDEX idx_content_nodes_json_gin ON public.content_nodes USING gin (content_json);

CREATE INDEX idx_content_nodes_metadata_gin ON public.content_nodes USING gin (metadata);

CREATE INDEX idx_content_nodes_parent ON public.content_nodes USING btree (parent_id, "order");

CREATE INDEX idx_content_nodes_path_gist ON public.content_nodes USING gist (path);

CREATE INDEX idx_content_nodes_time ON public.content_nodes USING btree (entity_id, start_ms) WHERE (start_ms IS NOT NULL);

CREATE INDEX idx_content_nodes_type ON public.content_nodes USING btree (entity_type, type);

COMMENT ON TABLE public.content_nodes IS 'العقد';

COMMENT ON COLUMN public.content_nodes.id IS 'المعرّف';

COMMENT ON COLUMN public.content_nodes.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.content_nodes.entity_type IS 'نوع الأصل';

COMMENT ON COLUMN public.content_nodes.entity_id IS 'معرف الأصل';

COMMENT ON COLUMN public.content_nodes.parent_id IS 'العقدة الأب';

COMMENT ON COLUMN public.content_nodes.depth IS 'عمق العقدة';

COMMENT ON COLUMN public.content_nodes.is_leaf IS 'عقدة ورقة';

COMMENT ON COLUMN public.content_nodes.type IS 'نوع العقدة';

COMMENT ON COLUMN public.content_nodes.title IS 'العنوان';

COMMENT ON COLUMN public.content_nodes.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.content_nodes."order" IS 'ترتيب العقدة';

COMMENT ON COLUMN public.content_nodes.folio_number IS 'رقم اللوحة';

COMMENT ON COLUMN public.content_nodes.folio_side IS 'وجه اللوحة';

COMMENT ON COLUMN public.content_nodes.page_number IS 'ترقيم الصفحة';

COMMENT ON COLUMN public.content_nodes.start_ms IS 'بداية الفترة';

COMMENT ON COLUMN public.content_nodes.end_ms IS 'نهاية الفترة';

COMMENT ON COLUMN public.content_nodes.word_count IS 'عدد الكلمات';

COMMENT ON COLUMN public.content_nodes.char_count IS 'عدد الحروف';

COMMENT ON COLUMN public.content_nodes.reading_time_minutes IS 'زمن القراءة';

COMMENT ON COLUMN public.content_nodes.content_hash IS 'بصمة المحتوى';

COMMENT ON COLUMN public.content_nodes.content_html IS 'المتن الجاهز';

COMMENT ON COLUMN public.content_nodes.plain_text IS 'النص المجرد';

COMMENT ON COLUMN public.content_nodes.content_json IS 'شجرة المحرر';

COMMENT ON COLUMN public.content_nodes.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.content_nodes.transcription_status IS 'حالة التفريغ';

COMMENT ON COLUMN public.content_nodes.is_manually_edited IS 'تحرير يدوي';

COMMENT ON COLUMN public.content_nodes.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.content_nodes.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.content_nodes.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.content_nodes.path IS 'المسار الهرمي';

COMMENT ON COLUMN public.content_nodes.confidence_score IS 'درجة الثقة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
