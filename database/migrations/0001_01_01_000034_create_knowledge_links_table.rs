// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.knowledge_links (
    id uuid NOT NULL,
    source_urn character varying(255) NOT NULL,
    target_urn character varying(255) NOT NULL,
    source_type character varying(50) NOT NULL,
    source_id character varying(100) NOT NULL,
    source_anchor_id character varying(100),
    target_type character varying(50) NOT NULL,
    target_id character varying(100) NOT NULL,
    target_anchor_id character varying(100),
    relation_type character varying(50) NOT NULL,
    is_bidirectional boolean DEFAULT false NOT NULL,
    weight numeric(3,2) DEFAULT '1'::numeric NOT NULL,
    confidence numeric(3,2) DEFAULT '1'::numeric NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    verified_by uuid,
    verified_at timestamp(6) with time zone,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    anchor_text character varying(500),
    status character varying(30) DEFAULT 'active'::character varying NOT NULL,
    notes text,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_klinks_source_type CHECK (((source_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying, 'content_node'::character varying, 'quran_ayah'::character varying, 'matn_node'::character varying])::text[]))),
    CONSTRAINT chk_klinks_target_type CHECK (((target_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying, 'content_node'::character varying, 'quran_ayah'::character varying, 'matn_node'::character varying])::text[])))
);

ALTER TABLE ONLY public.knowledge_links
    ADD CONSTRAINT knowledge_links_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.knowledge_links
    ADD CONSTRAINT knowledge_links_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.knowledge_links
    ADD CONSTRAINT knowledge_links_verified_by_foreign FOREIGN KEY (verified_by) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_klinks_relation ON public.knowledge_links USING btree (relation_type);

CREATE INDEX idx_klinks_source ON public.knowledge_links USING btree (source_type, source_id, source_anchor_id);

CREATE INDEX idx_klinks_source_urn ON public.knowledge_links USING btree (source_urn);

CREATE INDEX idx_klinks_target ON public.knowledge_links USING btree (target_type, target_id, target_anchor_id);

CREATE INDEX idx_klinks_target_urn ON public.knowledge_links USING btree (target_urn);

CREATE UNIQUE INDEX uq_knowledge_link_active ON public.knowledge_links USING btree (source_type, source_id, source_anchor_id, target_type, target_id, target_anchor_id, relation_type) NULLS NOT DISTINCT WHERE (deleted_at IS NULL);

COMMENT ON TABLE public.knowledge_links IS 'الروابط';

COMMENT ON COLUMN public.knowledge_links.id IS 'المعرّف';

COMMENT ON COLUMN public.knowledge_links.source_urn IS 'URN المصدر';

COMMENT ON COLUMN public.knowledge_links.target_urn IS 'URN الهدف';

COMMENT ON COLUMN public.knowledge_links.source_type IS 'نوع المصدر';

COMMENT ON COLUMN public.knowledge_links.source_id IS 'معرف المصدر';

COMMENT ON COLUMN public.knowledge_links.source_anchor_id IS 'المعرف الذري';

COMMENT ON COLUMN public.knowledge_links.target_type IS 'نوع الهدف';

COMMENT ON COLUMN public.knowledge_links.target_id IS 'معرف الهدف';

COMMENT ON COLUMN public.knowledge_links.target_anchor_id IS 'المعرف الذري';

COMMENT ON COLUMN public.knowledge_links.relation_type IS 'نوع الرابط';

COMMENT ON COLUMN public.knowledge_links.is_bidirectional IS 'رابط ثنائي';

COMMENT ON COLUMN public.knowledge_links.weight IS 'وزن الرابط';

COMMENT ON COLUMN public.knowledge_links.confidence IS 'موثوقية الرابط';

COMMENT ON COLUMN public.knowledge_links.metadata IS 'البيانات الوصفية';

COMMENT ON COLUMN public.knowledge_links.verified_at IS 'تاريخ الاعتماد';

COMMENT ON COLUMN public.knowledge_links.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.knowledge_links.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.knowledge_links.anchor_text IS 'نص المرساة';
COMMENT ON COLUMN public.knowledge_links.status IS 'الحالة';
COMMENT ON COLUMN public.knowledge_links.notes IS 'ملاحظات';
COMMENT ON COLUMN public.knowledge_links.updated_at IS 'تاريخ التحديث';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
