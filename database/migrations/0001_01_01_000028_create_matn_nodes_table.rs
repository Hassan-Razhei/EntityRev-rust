// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.matn_nodes (
    id uuid NOT NULL,
    canonical_urn character varying(255),
    matn_entity_type character varying(50) NOT NULL,
    matn_entity_id uuid NOT NULL,
    author_id uuid,
    parent_id uuid,
    type character varying(50) NOT NULL,
    matn_style character varying(20) DEFAULT 'prose'::character varying NOT NULL,
    bayt_number integer,
    meter character varying(100),
    rhyme character varying(50),
    title character varying(500),
    order_index integer DEFAULT 0 NOT NULL,
    content_json jsonb NOT NULL,
    plain_text text NOT NULL,
    commentaries jsonb DEFAULT '[]'::jsonb NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    path public.ltree,
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_matn_entity_type CHECK (((matn_entity_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying])::text[]))),
    CONSTRAINT chk_matn_node_type CHECK (((type)::text = ANY ((ARRAY['sub-book'::character varying, 'bab'::character varying, 'fasl'::character varying, 'matn_sentence'::character varying, 'matn_bayt'::character varying])::text[]))),
    CONSTRAINT chk_matn_style CHECK (((matn_style)::text = ANY ((ARRAY['prose'::character varying, 'verse'::character varying])::text[])))
);

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_canonical_urn_unique UNIQUE (canonical_urn);

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_author_id_foreign FOREIGN KEY (author_id) REFERENCES public.authors(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.matn_nodes(id) DEFERRABLE INITIALLY DEFERRED;

CREATE INDEX idx_matn_nodes_author ON public.matn_nodes USING btree (author_id);

CREATE INDEX idx_matn_nodes_bayt ON public.matn_nodes USING btree (bayt_number);

CREATE INDEX idx_matn_nodes_canonical_urn ON public.matn_nodes USING btree (canonical_urn);

CREATE INDEX idx_matn_nodes_commentaries_gin ON public.matn_nodes USING gin (commentaries);

CREATE INDEX idx_matn_nodes_entity ON public.matn_nodes USING btree (matn_entity_type, matn_entity_id);

CREATE INDEX idx_matn_nodes_parent_order ON public.matn_nodes USING btree (parent_id, order_index);

CREATE INDEX idx_matn_nodes_path_gist ON public.matn_nodes USING gist (path);

CREATE INDEX idx_matn_nodes_type_style ON public.matn_nodes USING btree (type, matn_style);

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;

COMMENT ON TABLE public.matn_nodes IS 'المتون';

COMMENT ON COLUMN public.matn_nodes.id IS 'المعرّف';

COMMENT ON COLUMN public.matn_nodes.canonical_urn IS 'المعرف الكوني';

COMMENT ON COLUMN public.matn_nodes.matn_entity_type IS 'نوع الأصل';

COMMENT ON COLUMN public.matn_nodes.matn_entity_id IS 'معرف الأصل';

COMMENT ON COLUMN public.matn_nodes.parent_id IS 'العقدة الأب';

COMMENT ON COLUMN public.matn_nodes.type IS 'نوع العقدة';

COMMENT ON COLUMN public.matn_nodes.matn_style IS 'نمط المتن';

COMMENT ON COLUMN public.matn_nodes.bayt_number IS 'الترقيم التسلسلي';

COMMENT ON COLUMN public.matn_nodes.meter IS 'بحر النظم';

COMMENT ON COLUMN public.matn_nodes.rhyme IS 'حرف الروي';

COMMENT ON COLUMN public.matn_nodes.title IS 'العنوان';

COMMENT ON COLUMN public.matn_nodes.order_index IS 'الترتيب';

COMMENT ON COLUMN public.matn_nodes.content_json IS 'وثيقة المحرر';

COMMENT ON COLUMN public.matn_nodes.plain_text IS 'النص المجرد';

COMMENT ON COLUMN public.matn_nodes.commentaries IS 'الشروح';

COMMENT ON COLUMN public.matn_nodes.metadata IS 'البيانات العروضية';

COMMENT ON COLUMN public.matn_nodes.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.matn_nodes.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.matn_nodes.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.matn_nodes.path IS 'المسار الهرمي';

COMMENT ON COLUMN public.matn_nodes.created_by IS 'أنشئ بواسطة';
COMMENT ON COLUMN public.matn_nodes.updated_by IS 'حُدّث بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
