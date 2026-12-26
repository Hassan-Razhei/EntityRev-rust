// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.node_revisions (
    id uuid NOT NULL,
    node_type character varying(50) DEFAULT 'content_node'::character varying NOT NULL,
    node_id uuid NOT NULL,
    version_number integer NOT NULL,
    content_hash character(64) NOT NULL,
    title character varying(500) NOT NULL,
    content_html text,
    content_json jsonb,
    plain_text text,
    word_count integer DEFAULT 0 NOT NULL,
    char_count integer DEFAULT 0 NOT NULL,
    change_summary text,
    reason character varying(255),
    created_by uuid,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    change_type character varying(50) DEFAULT 'edit'::character varying NOT NULL,
    patch_diff jsonb,
    is_minor boolean DEFAULT false NOT NULL,
    is_approved boolean DEFAULT true NOT NULL
);

ALTER TABLE ONLY public.node_revisions
    ADD CONSTRAINT node_revisions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.node_revisions
    ADD CONSTRAINT uq_node_version UNIQUE (node_id, version_number);

ALTER TABLE ONLY public.node_revisions
    ADD CONSTRAINT node_revisions_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_node_revisions_hash ON public.node_revisions USING btree (node_type, node_id, content_hash);

CREATE INDEX idx_revisions_author ON public.node_revisions USING btree (created_by);

CREATE INDEX idx_revisions_hash ON public.node_revisions USING btree (node_id, content_hash);

CREATE INDEX idx_revisions_node ON public.node_revisions USING btree (node_id, version_number DESC);

COMMENT ON TABLE public.node_revisions IS 'المراجعات';

COMMENT ON COLUMN public.node_revisions.id IS 'المعرّف';

COMMENT ON COLUMN public.node_revisions.node_type IS 'نوع العقدة';

COMMENT ON COLUMN public.node_revisions.node_id IS 'معرف العقدة';

COMMENT ON COLUMN public.node_revisions.version_number IS 'رقم الإصدار';

COMMENT ON COLUMN public.node_revisions.content_hash IS 'بصمة المحتوى';

COMMENT ON COLUMN public.node_revisions.title IS 'عنوان النسخة';

COMMENT ON COLUMN public.node_revisions.content_html IS 'لقطة النص';

COMMENT ON COLUMN public.node_revisions.content_json IS 'لقطة المحرر';

COMMENT ON COLUMN public.node_revisions.plain_text IS 'لقطة النص';

COMMENT ON COLUMN public.node_revisions.word_count IS 'عدد الكلمات';

COMMENT ON COLUMN public.node_revisions.char_count IS 'عدد الحروف';

COMMENT ON COLUMN public.node_revisions.change_summary IS 'ملخص التغييرات';

COMMENT ON COLUMN public.node_revisions.reason IS 'سبب التعديل';

COMMENT ON COLUMN public.node_revisions.created_at IS 'تاريخ المراجعة';

COMMENT ON COLUMN public.node_revisions.change_type IS 'نوع التغيير';
COMMENT ON COLUMN public.node_revisions.patch_diff IS 'فرق التعديل';
COMMENT ON COLUMN public.node_revisions.is_minor IS 'تعديل طفيف';
COMMENT ON COLUMN public.node_revisions.is_approved IS 'معتمد';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
