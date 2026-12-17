// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.block_lineage (
    id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id character varying(100) NOT NULL,
    old_anchor_id character varying(100) NOT NULL,
    new_anchor_id character varying(100),
    action character varying(30) NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE ONLY public.block_lineage
    ADD CONSTRAINT block_lineage_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.block_lineage
    ADD CONSTRAINT uq_block_lineage_forward UNIQUE (entity_type, entity_id, old_anchor_id, new_anchor_id, action);

CREATE INDEX idx_block_lineage_entity ON public.block_lineage USING btree (entity_type, entity_id);

CREATE INDEX idx_block_lineage_reverse ON public.block_lineage USING btree (entity_type, entity_id, new_anchor_id) WHERE (new_anchor_id IS NOT NULL);

COMMENT ON TABLE public.block_lineage IS 'أنساب الذرات';

COMMENT ON COLUMN public.block_lineage.id IS 'المعرّف';

COMMENT ON COLUMN public.block_lineage.entity_type IS 'نوع الكيان';

COMMENT ON COLUMN public.block_lineage.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.block_lineage.old_anchor_id IS 'معرف الذرة';

COMMENT ON COLUMN public.block_lineage.new_anchor_id IS 'معرف الذرة';

COMMENT ON COLUMN public.block_lineage.action IS 'نوع العملية';

COMMENT ON COLUMN public.block_lineage.created_at IS 'تاريخ النسب';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
