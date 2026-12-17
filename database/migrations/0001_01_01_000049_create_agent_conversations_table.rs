// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.agent_conversations (
    id character varying(36) NOT NULL,
    participant_type character varying(255),
    participant_id uuid,
    title character varying(255) NOT NULL,
    created_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone,
    entity_type character varying(255),
    entity_id uuid,
    node_slug character varying(255)
);

ALTER TABLE ONLY public.agent_conversations
    ADD CONSTRAINT agent_conversations_pkey PRIMARY KEY (id);

CREATE INDEX agent_conversations_entity_type_entity_id_index ON public.agent_conversations USING btree (entity_type, entity_id);

CREATE INDEX agent_conversations_node_slug_index ON public.agent_conversations USING btree (node_slug);

CREATE INDEX agent_conversations_participant_entity_idx ON public.agent_conversations USING btree (participant_type, participant_id, entity_type, entity_id, updated_at);

CREATE INDEX participant_updated_at_index ON public.agent_conversations USING btree (participant_type, participant_id, updated_at);
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
