// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.comments (
    id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    anchor_id character varying(100),
    user_id uuid NOT NULL,
    parent_id uuid,
    content text NOT NULL,
    status character varying(20) DEFAULT 'approved'::character varying NOT NULL,
    is_internal boolean DEFAULT false NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    likes_count integer DEFAULT 0 NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT chk_comments_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying, 'flagged'::character varying])::text[])))
);

ALTER TABLE ONLY public.comments
    ADD CONSTRAINT comments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.comments
    ADD CONSTRAINT comments_parent_id_foreign FOREIGN KEY (parent_id) REFERENCES public.comments(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.comments
    ADD CONSTRAINT comments_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

CREATE INDEX idx_comments_entity_anchor ON public.comments USING btree (entity_type, entity_id, anchor_id);

CREATE INDEX idx_comments_parent ON public.comments USING btree (parent_id);

CREATE INDEX idx_comments_status ON public.comments USING btree (status, is_internal);

CREATE INDEX idx_comments_user ON public.comments USING btree (user_id);

COMMENT ON TABLE public.comments IS 'التعليقات';

COMMENT ON COLUMN public.comments.id IS 'المعرّف';

COMMENT ON COLUMN public.comments.entity_type IS 'نوع الكيان';

COMMENT ON COLUMN public.comments.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.comments.anchor_id IS 'المعرف الذري';

COMMENT ON COLUMN public.comments.parent_id IS 'التعليق الأب';

COMMENT ON COLUMN public.comments.content IS 'نص التعليق';

COMMENT ON COLUMN public.comments.status IS 'حالة التعليق';

COMMENT ON COLUMN public.comments.is_internal IS 'ملاحظة داخلية';

COMMENT ON COLUMN public.comments.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.comments.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.comments.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.comments.likes_count IS 'عدد الإعجابات';
COMMENT ON COLUMN public.comments.metadata IS 'البيانات الوصفية';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
