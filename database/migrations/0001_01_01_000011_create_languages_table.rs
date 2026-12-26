// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.languages (
    id uuid NOT NULL,
    code character varying(10) NOT NULL,
    name_arabic character varying(100) NOT NULL,
    name_native character varying(100) NOT NULL,
    direction character varying(3) DEFAULT 'rtl'::character varying NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    name_en character varying(100),
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_languages_direction CHECK (((direction)::text = ANY ((ARRAY['rtl'::character varying, 'ltr'::character varying])::text[])))
);

ALTER TABLE ONLY public.languages
    ADD CONSTRAINT languages_code_unique UNIQUE (code);

ALTER TABLE ONLY public.languages
    ADD CONSTRAINT languages_pkey PRIMARY KEY (id);

CREATE INDEX idx_languages_code ON public.languages USING btree (code);

COMMENT ON TABLE public.languages IS 'اللغات';

COMMENT ON COLUMN public.languages.id IS 'المعرّف';

COMMENT ON COLUMN public.languages.code IS 'كود اللغة';

COMMENT ON COLUMN public.languages.name_arabic IS 'الاسم بالعربية';

COMMENT ON COLUMN public.languages.name_native IS 'الاسم الأصلي';

COMMENT ON COLUMN public.languages.direction IS 'اتجاه الكتابة';

COMMENT ON COLUMN public.languages.is_active IS 'حالة التفعيل';

COMMENT ON COLUMN public.languages.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.languages.name_en IS 'الاسم بالإنجليزية';
COMMENT ON COLUMN public.languages.updated_at IS 'تاريخ التحديث';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
