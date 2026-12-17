// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE UNLOGGED SEQUENCE public.document_locks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

CREATE UNLOGGED TABLE public.document_locks (
    id bigint NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    user_id uuid NOT NULL,
    lock_token character varying(100) NOT NULL,
    locked_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at timestamp(6) with time zone NOT NULL,
    created_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone
);

ALTER SEQUENCE public.document_locks_id_seq OWNED BY public.document_locks.id;

ALTER TABLE ONLY public.document_locks ALTER COLUMN id SET DEFAULT nextval('public.document_locks_id_seq'::regclass);

ALTER TABLE ONLY public.document_locks
    ADD CONSTRAINT document_locks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.document_locks
    ADD CONSTRAINT uniq_document_locks_entity UNIQUE (entity_type, entity_id);

CREATE INDEX idx_document_locks_expires ON public.document_locks USING btree (expires_at);

COMMENT ON TABLE public.document_locks IS 'أقفال تحرير المستند الكامل (Full View)';

COMMENT ON COLUMN public.document_locks.entity_type IS 'book|manuscript|audio|video';

COMMENT ON COLUMN public.document_locks.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.document_locks.user_id IS 'حائز القفل';

COMMENT ON COLUMN public.document_locks.lock_token IS 'رمز القفل';

COMMENT ON COLUMN public.document_locks.locked_at IS 'حيازة القفل';

COMMENT ON COLUMN public.document_locks.expires_at IS 'انتهاء صلاحية';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
