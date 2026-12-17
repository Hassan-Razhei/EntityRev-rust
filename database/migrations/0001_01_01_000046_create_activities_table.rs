// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.activities (
    id uuid NOT NULL,
    user_id uuid,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    activity_type character varying(100) NOT NULL,
    batch_uuid uuid,
    description text,
    changes jsonb,
    ip_address inet,
    user_agent text,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_activities_batch ON public.activities USING btree (batch_uuid) WHERE (batch_uuid IS NOT NULL);

CREATE INDEX idx_activities_entity ON public.activities USING btree (entity_type, entity_id);

CREATE INDEX idx_activities_type ON public.activities USING btree (activity_type);

CREATE INDEX idx_activities_user ON public.activities USING btree (user_id, created_at);

COMMENT ON TABLE public.activities IS 'النشاطات';

COMMENT ON COLUMN public.activities.id IS 'المعرّف';

COMMENT ON COLUMN public.activities.entity_type IS 'نوع الكيان';

COMMENT ON COLUMN public.activities.entity_id IS 'معرف الكيان';

COMMENT ON COLUMN public.activities.activity_type IS 'نوع النشاط';

COMMENT ON COLUMN public.activities.batch_uuid IS 'معرّف الحزمة';

COMMENT ON COLUMN public.activities.description IS 'الوصف';

COMMENT ON COLUMN public.activities.changes IS 'لقطة الفوارق';

COMMENT ON COLUMN public.activities.ip_address IS 'عنوان IP';

COMMENT ON COLUMN public.activities.user_agent IS 'بيئة المتصفح';

COMMENT ON COLUMN public.activities.created_at IS 'تاريخ الإنشاء';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
