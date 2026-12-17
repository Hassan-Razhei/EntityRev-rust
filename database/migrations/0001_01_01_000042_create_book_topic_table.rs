// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.book_topic (
    book_id uuid NOT NULL,
    topic_id uuid NOT NULL
);

ALTER TABLE ONLY public.book_topic
    ADD CONSTRAINT book_topic_pkey PRIMARY KEY (book_id, topic_id);

ALTER TABLE ONLY public.book_topic
    ADD CONSTRAINT book_topic_book_id_foreign FOREIGN KEY (book_id) REFERENCES public.books(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.book_topic
    ADD CONSTRAINT book_topic_topic_id_foreign FOREIGN KEY (topic_id) REFERENCES public.topics(id) ON DELETE CASCADE;

CREATE INDEX idx_book_topic_topic ON public.book_topic USING btree (topic_id);

COMMENT ON TABLE public.book_topic IS 'جسر ربط';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
