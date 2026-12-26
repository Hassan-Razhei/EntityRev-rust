// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.notes (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    node_id uuid,
    anchor_id character varying(100),
    highlight_text text,
    highlight_color character varying(30) DEFAULT 'yellow'::character varying NOT NULL,
    content text NOT NULL,
    is_private boolean DEFAULT true NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    title character varying(500),
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT chk_notes_highlight_color CHECK (((highlight_color)::text = ANY ((ARRAY['yellow'::character varying, 'green'::character varying, 'blue'::character varying, 'pink'::character varying, 'orange'::character varying, 'purple'::character varying])::text[])))
);

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_node_id_foreign FOREIGN KEY (node_id) REFERENCES public.content_nodes(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

CREATE INDEX idx_notes_node_anchor ON public.notes USING btree (node_id, anchor_id);

CREATE INDEX idx_notes_user_entity ON public.notes USING btree (user_id, entity_type, entity_id);

COMMENT ON TABLE public.notes IS 'الحواشي';

COMMENT ON COLUMN public.notes.id IS 'المعرّف';

COMMENT ON COLUMN public.notes.entity_type IS 'نوع الكيان';

COMMENT ON COLUMN public.notes.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.notes.anchor_id IS 'الموضع الذري';

COMMENT ON COLUMN public.notes.highlight_text IS 'النص المقتبس';

COMMENT ON COLUMN public.notes.highlight_color IS 'لون التظليل';

COMMENT ON COLUMN public.notes.content IS 'تعليق الباحث';

COMMENT ON COLUMN public.notes.is_private IS 'خصوصية الملاحظة';

COMMENT ON COLUMN public.notes.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.notes.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.notes.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.notes.title IS 'العنوان';
COMMENT ON COLUMN public.notes.metadata IS 'البيانات الوصفية';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
