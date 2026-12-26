// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.shelves (
    id uuid NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    library_name character varying(255),
    hall_name character varying(100),
    cabinet_number character varying(50),
    shelf_number character varying(50),
    description text,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    capacity integer,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    deleted_at timestamp(6) with time zone
);

ALTER TABLE ONLY public.shelves
    ADD CONSTRAINT shelves_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.shelves
    ADD CONSTRAINT shelves_slug_unique UNIQUE (slug);

CREATE INDEX idx_shelves_slug ON public.shelves USING btree (slug);

ALTER TABLE ONLY public.shelves
    ADD CONSTRAINT shelves_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX idx_shelves_metadata_gin ON public.shelves USING gin (metadata);

COMMENT ON TABLE public.shelves IS 'الخزائن';

COMMENT ON COLUMN public.shelves.id IS 'المعرّف';

COMMENT ON COLUMN public.shelves.name IS 'اسم الخزانة';

COMMENT ON COLUMN public.shelves.slug IS 'المعرف النصي';

COMMENT ON COLUMN public.shelves.library_name IS 'دار الكتب';

COMMENT ON COLUMN public.shelves.hall_name IS 'القاعة';

COMMENT ON COLUMN public.shelves.cabinet_number IS 'رقم الدولاب';

COMMENT ON COLUMN public.shelves.shelf_number IS 'رقم الرف';

COMMENT ON COLUMN public.shelves.description IS 'الوصف';

COMMENT ON COLUMN public.shelves.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.shelves.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.shelves.capacity IS 'السعة';
COMMENT ON COLUMN public.shelves.metadata IS 'البيانات الوصفية';
COMMENT ON COLUMN public.shelves.created_by IS 'أنشئ بواسطة';
COMMENT ON COLUMN public.shelves.deleted_at IS 'ختم الحذف';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
