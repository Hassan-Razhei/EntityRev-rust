// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.content_chunks (
    id uuid NOT NULL,
    content_node_id uuid NOT NULL,
    entity_type character varying(255) NOT NULL,
    entity_id uuid NOT NULL,
    chunk_index integer NOT NULL,
    hierarchy_path text,
    content text NOT NULL,
    normalized_content text NOT NULL,
    search_vector tsvector,
    embedding public.vector(1536),
    estimated_tokens integer DEFAULT 0 NOT NULL,
    embedding_model character varying(100),
    content_hash character varying(64) NOT NULL,
    metadata jsonb,
    created_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone
);

ALTER TABLE ONLY public.content_chunks
    ADD CONSTRAINT content_chunks_node_chunk_unique UNIQUE (content_node_id, chunk_index);

ALTER TABLE ONLY public.content_chunks
    ADD CONSTRAINT content_chunks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.content_chunks
    ADD CONSTRAINT content_chunks_content_node_id_foreign FOREIGN KEY (content_node_id) REFERENCES public.content_nodes(id) ON DELETE CASCADE;

CREATE INDEX content_chunks_content_hash_index ON public.content_chunks USING btree (content_hash);

CREATE INDEX content_chunks_embedding_hnsw_idx ON public.content_chunks USING hnsw (embedding public.vector_cosine_ops);

CREATE INDEX content_chunks_entity_type_entity_id_index ON public.content_chunks USING btree (entity_type, entity_id);

CREATE INDEX content_chunks_search_vector_gin ON public.content_chunks USING gin (search_vector);
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
