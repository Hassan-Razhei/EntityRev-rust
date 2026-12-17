// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.ai_usage_logs (
    id uuid NOT NULL,
    invocation_id character varying(64),
    user_id uuid,
    conversation_id character varying(36),
    operation character varying(40) NOT NULL,
    agent_class character varying(255),
    provider character varying(50) NOT NULL,
    model character varying(100) NOT NULL,
    input_tokens integer DEFAULT 0 NOT NULL,
    output_tokens integer DEFAULT 0 NOT NULL,
    cache_read_tokens integer DEFAULT 0 NOT NULL,
    reasoning_tokens integer DEFAULT 0 NOT NULL,
    total_tokens integer DEFAULT 0 NOT NULL,
    estimated_cost_usd numeric(12,6) DEFAULT '0'::numeric NOT NULL,
    created_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone
);

ALTER TABLE ONLY public.ai_usage_logs
    ADD CONSTRAINT ai_usage_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.ai_usage_logs
    ADD CONSTRAINT ai_usage_logs_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX ai_usage_logs_conversation_id_index ON public.ai_usage_logs USING btree (conversation_id);

CREATE INDEX ai_usage_logs_invocation_id_index ON public.ai_usage_logs USING btree (invocation_id);

CREATE INDEX ai_usage_logs_model_index ON public.ai_usage_logs USING btree (model);

CREATE INDEX ai_usage_logs_operation_index ON public.ai_usage_logs USING btree (operation);

CREATE INDEX ai_usage_logs_provider_index ON public.ai_usage_logs USING btree (provider);

CREATE INDEX ai_usage_user_date_idx ON public.ai_usage_logs USING btree (user_id, created_at);
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
