// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE SEQUENCE public.pending_tree_operations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE TABLE public.pending_tree_operations (
    id bigint NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    operation character varying(30) NOT NULL,
    deleted_at timestamp(6) with time zone,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    processed_at timestamp(6) with time zone,
    root_path public.ltree NOT NULL,
    payload jsonb,
    created_by uuid,
    CONSTRAINT chk_pending_operation CHECK (((operation)::text = ANY ((ARRAY['soft_delete'::character varying, 'restore'::character varying, 'hard_delete'::character varying])::text[]))),
    CONSTRAINT chk_pending_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'processing'::character varying, 'completed'::character varying, 'failed'::character varying])::text[])))
);

ALTER SEQUENCE public.pending_tree_operations_id_seq OWNED BY public.pending_tree_operations.id;

ALTER TABLE ONLY public.pending_tree_operations ALTER COLUMN id SET DEFAULT nextval('public.pending_tree_operations_id_seq'::regclass);

ALTER TABLE ONLY public.pending_tree_operations
    ADD CONSTRAINT pending_tree_operations_pkey PRIMARY KEY (id);

CREATE INDEX idx_pending_tree_ops ON public.pending_tree_operations USING btree (status, created_at) WHERE ((status)::text = 'pending'::text);

ALTER TABLE ONLY public.pending_tree_operations
    ADD CONSTRAINT pending_tree_operations_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

COMMENT ON TABLE public.pending_tree_operations IS 'الصندوق الصادر';

COMMENT ON COLUMN public.pending_tree_operations.id IS 'المعرّف التسلسلي';

COMMENT ON COLUMN public.pending_tree_operations.entity_type IS 'نوع الأصل';

COMMENT ON COLUMN public.pending_tree_operations.entity_id IS 'معرف الأصل';

COMMENT ON COLUMN public.pending_tree_operations.operation IS 'نوع العملية';

COMMENT ON COLUMN public.pending_tree_operations.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.pending_tree_operations.status IS 'حالة المعالجة';

COMMENT ON COLUMN public.pending_tree_operations.attempts IS 'عدد المحاولات';

COMMENT ON COLUMN public.pending_tree_operations.last_error IS 'آخر خطأ';

COMMENT ON COLUMN public.pending_tree_operations.created_at IS 'تاريخ الإدراج';

COMMENT ON COLUMN public.pending_tree_operations.processed_at IS 'اكتمال المعالجة';

COMMENT ON COLUMN public.pending_tree_operations.root_path IS 'مسار الجذر';

COMMENT ON COLUMN public.pending_tree_operations.payload IS 'الحمولة';
COMMENT ON COLUMN public.pending_tree_operations.created_by IS 'أنشئ بواسطة';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
