// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.quran_surahs (
    id smallint NOT NULL,
    name_arabic character varying(100) NOT NULL,
    name_english character varying(100) NOT NULL,
    revelation_type character varying(20) NOT NULL,
    ayahs_count smallint NOT NULL,
    order_index smallint NOT NULL,
    CONSTRAINT chk_quran_surahs_revelation CHECK (((revelation_type)::text = ANY ((ARRAY['meccan'::character varying, 'medinan'::character varying])::text[])))
);

ALTER TABLE ONLY public.quran_surahs
    ADD CONSTRAINT quran_surahs_order_index_unique UNIQUE (order_index);

ALTER TABLE ONLY public.quran_surahs
    ADD CONSTRAINT quran_surahs_pkey PRIMARY KEY (id);

COMMENT ON TABLE public.quran_surahs IS 'السور';

COMMENT ON COLUMN public.quran_surahs.id IS 'رقم السورة';

COMMENT ON COLUMN public.quran_surahs.name_arabic IS 'اسم السورة';

COMMENT ON COLUMN public.quran_surahs.name_english IS 'اسم السورة';

COMMENT ON COLUMN public.quran_surahs.revelation_type IS 'مكان النزول';

COMMENT ON COLUMN public.quran_surahs.ayahs_count IS 'عدد الآيات';

COMMENT ON COLUMN public.quran_surahs.order_index IS 'الترتيب المصحفي';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
