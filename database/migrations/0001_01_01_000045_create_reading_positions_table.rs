// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.reading_positions (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    node_id uuid,
    node_slug character varying(255),
    anchor_id character varying(100),
    page_number integer,
    scroll_offset integer DEFAULT 0 NOT NULL,
    "timestamp" numeric(10,3),
    progress_percentage numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    last_read_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    folio_number integer,
    folio_side character varying(2),
    playback_position_ms bigint,
    device_info character varying(255),
    CONSTRAINT chk_reading_positions_progress CHECK (((progress_percentage >= 0.00) AND (progress_percentage <= 100.00)))
);

ALTER TABLE ONLY public.reading_positions
    ADD CONSTRAINT reading_positions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.reading_positions
    ADD CONSTRAINT uq_user_entity_reading_pos UNIQUE (user_id, entity_type, entity_id);

ALTER TABLE ONLY public.reading_positions
    ADD CONSTRAINT reading_positions_node_id_foreign FOREIGN KEY (node_id) REFERENCES public.content_nodes(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.reading_positions
    ADD CONSTRAINT reading_positions_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

CREATE INDEX idx_reading_positions_entity ON public.reading_positions USING btree (entity_type, entity_id);

CREATE INDEX idx_reading_positions_user ON public.reading_positions USING btree (user_id, last_read_at);

COMMENT ON TABLE public.reading_positions IS 'مواضع القراءة';

COMMENT ON COLUMN public.reading_positions.id IS 'المعرّف';

COMMENT ON COLUMN public.reading_positions.entity_type IS 'نوع الأصل';

COMMENT ON COLUMN public.reading_positions.entity_id IS 'معرف الأصل';

COMMENT ON COLUMN public.reading_positions.node_slug IS 'المعرف النصي';

COMMENT ON COLUMN public.reading_positions.anchor_id IS 'الموضع الذري';

COMMENT ON COLUMN public.reading_positions.page_number IS 'الصفحة المادية';

COMMENT ON COLUMN public.reading_positions.scroll_offset IS 'إزاحة التمرير';

COMMENT ON COLUMN public.reading_positions."timestamp" IS 'موضع التشغيل';

COMMENT ON COLUMN public.reading_positions.progress_percentage IS 'نسبة التقدم';

COMMENT ON COLUMN public.reading_positions.last_read_at IS 'آخر قراءة';

COMMENT ON COLUMN public.reading_positions.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.reading_positions.updated_at IS 'تاريخ التحديث';

COMMENT ON COLUMN public.reading_positions.deleted_at IS 'ختم الحذف';

COMMENT ON COLUMN public.reading_positions.folio_number IS 'رقم اللوحة';
COMMENT ON COLUMN public.reading_positions.folio_side IS 'وجه اللوحة';
COMMENT ON COLUMN public.reading_positions.playback_position_ms IS 'موضع التشغيل بالمللي ثانية';
COMMENT ON COLUMN public.reading_positions.device_info IS 'معلومات الجهاز';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
