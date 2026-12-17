// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TABLE public.quran_ayahs (
    id integer NOT NULL,
    uuid uuid DEFAULT gen_random_uuid() NOT NULL,
    surah_id smallint NOT NULL,
    ayah_number smallint NOT NULL,
    juz smallint NOT NULL,
    hizb smallint NOT NULL,
    rub smallint NOT NULL,
    page smallint NOT NULL,
    manzil smallint,
    sajdah_type character varying(20),
    text_uthmani text NOT NULL,
    text_imlaei text NOT NULL,
    content_json jsonb NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    canonical_urn character varying(255) GENERATED ALWAYS AS (((('urn:entity:quran:ayah:'::text || (surah_id)::text) || ':'::text) || (ayah_number)::text)) STORED,
    CONSTRAINT chk_hizb CHECK (((hizb >= 1) AND (hizb <= 60))),
    CONSTRAINT chk_juz CHECK (((juz >= 1) AND (juz <= 30))),
    CONSTRAINT chk_manzil CHECK (((manzil IS NULL) OR ((manzil >= 1) AND (manzil <= 7)))),
    CONSTRAINT chk_page CHECK (((page >= 1) AND (page <= 604))),
    CONSTRAINT chk_sajdah_type CHECK (((sajdah_type IS NULL) OR ((sajdah_type)::text = ANY ((ARRAY['recommended'::character varying, 'obligatory'::character varying])::text[]))))
);

ALTER TABLE ONLY public.quran_ayahs
    ADD CONSTRAINT quran_ayahs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quran_ayahs
    ADD CONSTRAINT quran_ayahs_uuid_unique UNIQUE (uuid);

ALTER TABLE ONLY public.quran_ayahs
    ADD CONSTRAINT uq_surah_ayah UNIQUE (surah_id, ayah_number);

ALTER TABLE ONLY public.quran_ayahs
    ADD CONSTRAINT quran_ayahs_surah_id_foreign FOREIGN KEY (surah_id) REFERENCES public.quran_surahs(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX idx_quran_ayahs_canonical_urn ON public.quran_ayahs USING btree (canonical_urn);

CREATE INDEX idx_quran_ayahs_imlaei_trgm ON public.quran_ayahs USING gin (text_imlaei public.gin_trgm_ops);

CREATE INDEX idx_quran_ayahs_juz_page ON public.quran_ayahs USING btree (juz, page);

CREATE INDEX idx_quran_ayahs_surah_ayah ON public.quran_ayahs USING btree (surah_id, ayah_number);

CREATE INDEX idx_quran_ayahs_uuid ON public.quran_ayahs USING btree (uuid);

COMMENT ON TABLE public.quran_ayahs IS 'الآيات';

COMMENT ON COLUMN public.quran_ayahs.id IS 'رقم الآية';

COMMENT ON COLUMN public.quran_ayahs.uuid IS 'معرّف UUID';

COMMENT ON COLUMN public.quran_ayahs.surah_id IS 'السورة';

COMMENT ON COLUMN public.quran_ayahs.ayah_number IS 'رقم الآية';

COMMENT ON COLUMN public.quran_ayahs.juz IS 'الجزء';

COMMENT ON COLUMN public.quran_ayahs.hizb IS 'الحزب';

COMMENT ON COLUMN public.quran_ayahs.rub IS 'الربع';

COMMENT ON COLUMN public.quran_ayahs.page IS 'صفحة المصحف';

COMMENT ON COLUMN public.quran_ayahs.manzil IS 'المنازل';

COMMENT ON COLUMN public.quran_ayahs.sajdah_type IS 'سجدة التلاوة';

COMMENT ON COLUMN public.quran_ayahs.text_uthmani IS 'الرسم العثماني';

COMMENT ON COLUMN public.quran_ayahs.text_imlaei IS 'الرسم الإملائي';

COMMENT ON COLUMN public.quran_ayahs.content_json IS 'وثيقة المحرر';

COMMENT ON COLUMN public.quran_ayahs.metadata IS 'أسباب النزول';

COMMENT ON COLUMN public.quran_ayahs.created_at IS 'تاريخ الإنشاء';

COMMENT ON COLUMN public.quran_ayahs.canonical_urn IS 'المعرف الكوني';
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
