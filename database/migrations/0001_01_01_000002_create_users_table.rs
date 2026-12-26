// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.users (
    id uuid NOT NULL,
    name character varying(255) NOT NULL,
    email character varying(255) NOT NULL,
    role character varying(50) DEFAULT 'guest'::character varying NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    email_verified_at timestamp(6) with time zone,
    password character varying(255) NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    last_studio_type character varying(255),
    last_studio_slug character varying(255),
    last_studio_child_id character varying(255),
    remember_token character varying(100),
    created_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone,
    deleted_at timestamp(6) with time zone
);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_unique UNIQUE (email);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

CREATE INDEX idx_users_created_at ON public.users USING btree (created_at);

CREATE INDEX idx_users_metadata_gin ON public.users USING gin (metadata);

CREATE INDEX users_is_active_index ON public.users USING btree (is_active);

CREATE INDEX users_role_index ON public.users USING btree (role);

COMMENT ON TABLE public.users IS 'المستخدمون';

COMMENT ON COLUMN public.users.id IS 'المعرّف';

COMMENT ON COLUMN public.users.name IS 'الاسم';

COMMENT ON COLUMN public.users.email IS 'البريد';

COMMENT ON COLUMN public.users.role IS 'الدور';

COMMENT ON COLUMN public.users.is_active IS 'نشط';

COMMENT ON COLUMN public.users.email_verified_at IS 'التحقق';

COMMENT ON COLUMN public.users.password IS 'المرور';

COMMENT ON COLUMN public.users.metadata IS 'البيانات';

COMMENT ON COLUMN public.users.last_studio_type IS 'الاستوديو';

COMMENT ON COLUMN public.users.last_studio_slug IS 'الأصل';

COMMENT ON COLUMN public.users.last_studio_child_id IS 'العقدة';

COMMENT ON COLUMN public.users.deleted_at IS 'ختم الحذف';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
