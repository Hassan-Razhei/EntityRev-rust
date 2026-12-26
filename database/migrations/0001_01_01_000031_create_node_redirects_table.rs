// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.node_redirects (
    id uuid NOT NULL,
    scheme character varying(50) DEFAULT 'slug'::character varying NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    old_identifier character varying(255) NOT NULL,
    node_id uuid NOT NULL,
    http_status smallint DEFAULT '301'::smallint NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT chk_node_redirects_http_status CHECK ((http_status = ANY (ARRAY[301, 302, 308])))
);

ALTER TABLE ONLY public.node_redirects
    ADD CONSTRAINT node_redirects_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.node_redirects
    ADD CONSTRAINT uq_node_redirects_identifier UNIQUE (scheme, entity_type, entity_id, old_identifier);

ALTER TABLE ONLY public.node_redirects
    ADD CONSTRAINT node_redirects_node_id_foreign FOREIGN KEY (node_id) REFERENCES public.content_nodes(id) ON DELETE CASCADE;

CREATE INDEX idx_node_redirects_target ON public.node_redirects USING btree (node_id);

COMMENT ON TABLE public.node_redirects IS 'إعادة التوجيه';

COMMENT ON COLUMN public.node_redirects.id IS 'المعرّف';

COMMENT ON COLUMN public.node_redirects.scheme IS 'مخطط المعرف';

COMMENT ON COLUMN public.node_redirects.entity_type IS 'نوع الأصل';

COMMENT ON COLUMN public.node_redirects.entity_id IS 'معرف الأصل';

COMMENT ON COLUMN public.node_redirects.old_identifier IS 'المعرف القديم';

COMMENT ON COLUMN public.node_redirects.node_id IS 'معرف العقدة';

COMMENT ON COLUMN public.node_redirects.http_status IS 'رمز التوجيه';

COMMENT ON COLUMN public.node_redirects.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.node_redirects.metadata IS 'البيانات الوصفية';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
