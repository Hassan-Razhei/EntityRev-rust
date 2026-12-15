--
-- PostgreSQL database dump
--


-- Dumped from database version 17.12 (Debian 17.12-0+deb13u1)
-- Dumped by pg_dump version 17.12 (Debian 17.12-0+deb13u1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: ltree; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS ltree WITH SCHEMA public;


--
-- Name: EXTENSION ltree; Type: COMMENT; Schema: -; Owner: -
--



--
-- Name: pg_trgm; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;


--
-- Name: EXTENSION pg_trgm; Type: COMMENT; Schema: -; Owner: -
--



--
-- Name: vector; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;


--
-- Name: EXTENSION vector; Type: COMMENT; Schema: -; Owner: -
--



--
-- Name: cleanup_orphaned_locks(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cleanup_orphaned_locks() RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    DELETE FROM studio_locks
    WHERE expires_at < NOW()
       OR NOT EXISTS (SELECT 1 FROM users WHERE id = studio_locks.user_id);
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    RETURN v_deleted_count;
END;
$$;


--
-- Name: fn_content_node_before_write(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_content_node_before_write() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
DECLARE
    v_parent_path LTREE;
    v_parent_depth INTEGER;
    v_node_label LTREE;
BEGIN
    v_node_label := replace(NEW.id::text, '-', '_')::ltree;

    IF NEW.parent_id IS NULL THEN
        NEW.path := v_node_label;
        NEW.depth := 0;
    ELSE
        SELECT path, depth INTO v_parent_path, v_parent_depth
        FROM content_nodes
        WHERE id = NEW.parent_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'العقدة الأب غير موجودة: %', NEW.parent_id
                USING ERRCODE = 'foreign_key_violation';
        END IF;

        IF v_parent_path IS NULL THEN
            RAISE EXCEPTION 'مسار العقدة الأب % فارغ (NULL)؛ لا يمكن احتساب مسار العقدة %. عبّئ مسارات الشجرة أولاً.', NEW.parent_id, NEW.id
                USING ERRCODE = 'check_violation';
        END IF;

        NEW.path := v_parent_path || v_node_label;
        NEW.depth := v_parent_depth + 1;
    END IF;

    NEW.is_leaf := TRUE;

    RETURN NEW;
END;
$$;


--
-- Name: fn_content_node_mark_parent_non_leaf(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_content_node_mark_parent_non_leaf() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
BEGIN
    IF NEW.parent_id IS NOT NULL THEN
        UPDATE content_nodes
        SET is_leaf = FALSE
        WHERE id = NEW.parent_id
          AND is_leaf IS DISTINCT FROM FALSE;
    END IF;

    RETURN NULL;
END;
$$;


--
-- Name: fn_content_node_parent_id_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_content_node_parent_id_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
BEGIN
    IF OLD.parent_id IS DISTINCT FROM NEW.parent_id
       AND COALESCE(current_setting('entity.tree_move_in_progress', true), 'off') <> 'on' THEN
        RAISE EXCEPTION 'يُحظر تعديل parent_id مباشرة؛ استخدم move_content_node() مع تفعيل entity.tree_move_in_progress=on.'
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: fn_content_node_refresh_parent_leaf(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_content_node_refresh_parent_leaf() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
BEGIN
    IF OLD.parent_id IS NOT NULL THEN
        UPDATE content_nodes AS parent
        SET is_leaf = NOT EXISTS (
            SELECT 1
            FROM content_nodes AS child
            WHERE child.parent_id = parent.id
        )
        WHERE parent.id = OLD.parent_id;
    END IF;

    RETURN NULL;
END;
$$;


--
-- Name: fn_generate_entity_lock_key(text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_generate_entity_lock_key(p_namespace text, p_entity_id uuid) RETURNS bigint
    LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
BEGIN
    RETURN pg_catalog.hashtextextended(p_namespace || ':' || p_entity_id::text, 0::bigint);
END;
$$;


--
-- Name: fn_process_pending_tree_operations_batch(integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_process_pending_tree_operations_batch(p_limit integer DEFAULT 10) RETURNS integer
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
    DECLARE
        v_op RECORD;
        v_affected INTEGER;
        v_processed INTEGER := 0;
    BEGIN
        FOR v_op IN
            SELECT id, entity_type, entity_id, root_path, operation, deleted_at
            FROM pending_tree_operations
            WHERE status = 'pending'
            ORDER BY created_at ASC
            LIMIT p_limit
            FOR UPDATE SKIP LOCKED
        LOOP
            UPDATE pending_tree_operations
            SET status = 'processing'
            WHERE id = v_op.id;

            BEGIN
                IF v_op.operation IN ('soft_delete', 'restore') THEN
                    WITH batch AS (
                        SELECT id
                        FROM content_nodes
                        WHERE entity_type = v_op.entity_type
                          AND entity_id = v_op.entity_id
                          AND path <@ v_op.root_path
                          AND deleted_at IS DISTINCT FROM
                              (CASE WHEN v_op.operation = 'soft_delete' THEN NULL ELSE v_op.deleted_at END)
                        LIMIT 5000
                        FOR UPDATE SKIP LOCKED
                    )
                    UPDATE content_nodes
                    SET deleted_at = CASE WHEN v_op.operation = 'soft_delete' THEN v_op.deleted_at ELSE NULL END
                    WHERE id IN (SELECT id FROM batch);

                    GET DIAGNOSTICS v_affected = ROW_COUNT;
                ELSIF v_op.operation = 'hard_delete' THEN
                    v_affected := 0;
                ELSE
                    v_affected := 0;
                END IF;

                UPDATE pending_tree_operations
                SET status = 'completed', processed_at = NOW()
                WHERE id = v_op.id;

                v_processed := v_processed + 1;
            EXCEPTION WHEN OTHERS THEN
                UPDATE pending_tree_operations
                SET status = 'failed', last_error = SQLERRM
                WHERE id = v_op.id;
            END;
        END LOOP;

        RETURN v_processed;
    END;
    $$;


--
-- Name: fn_sync_content_node_soft_delete(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_sync_content_node_soft_delete() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
DECLARE
    v_descendants_count INT;
BEGIN
    IF COALESCE(current_setting('entity.cascade_in_progress', true), 'off') = 'on' THEN
        RETURN NEW;
    END IF;

    IF (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) THEN
        IF NEW.path IS NOT NULL THEN
            SELECT COUNT(*) INTO v_descendants_count
            FROM content_nodes
            WHERE entity_id = NEW.entity_id
              AND path <@ NEW.path
              AND id <> NEW.id
              AND deleted_at IS NULL;

            PERFORM set_config('entity.cascade_in_progress', 'on', true);
            IF v_descendants_count <= 500 THEN
                UPDATE content_nodes
                SET deleted_at = NEW.deleted_at
                WHERE entity_id = NEW.entity_id
                  AND path <@ NEW.path
                  AND id <> NEW.id
                  AND deleted_at IS NULL;
            ELSE
                INSERT INTO pending_tree_operations (
                    entity_type, entity_id, root_path, operation, deleted_at, status
                ) VALUES (
                    NEW.entity_type, NEW.entity_id, NEW.path, 'soft_delete', NEW.deleted_at, 'pending'
                );
            END IF;
            PERFORM set_config('entity.cascade_in_progress', 'off', true);
        END IF;
    ELSIF (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL) THEN
        IF NEW.path IS NOT NULL THEN
            SELECT COUNT(*) INTO v_descendants_count
            FROM content_nodes
            WHERE entity_id = NEW.entity_id
              AND path <@ NEW.path
              AND id <> NEW.id
              AND deleted_at = OLD.deleted_at;

            PERFORM set_config('entity.cascade_in_progress', 'on', true);
            IF v_descendants_count <= 500 THEN
                UPDATE content_nodes
                SET deleted_at = NULL
                WHERE entity_id = NEW.entity_id
                  AND path <@ NEW.path
                  AND id <> NEW.id
                  AND deleted_at = OLD.deleted_at;
            ELSE
                INSERT INTO pending_tree_operations (
                    entity_type, entity_id, root_path, operation, deleted_at, status
                ) VALUES (
                    NEW.entity_type, NEW.entity_id, NEW.path, 'restore', OLD.deleted_at, 'pending'
                );
            END IF;
            PERFORM set_config('entity.cascade_in_progress', 'off', true);
        END IF;
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: get_block_provenance(character varying, character varying, character varying); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_block_provenance(p_entity_type character varying, p_entity_id character varying, p_anchor_id character varying) RETURNS TABLE(ancestor_anchor_id character varying, action character varying, created_at timestamp with time zone, depth integer)
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
WITH RECURSIVE provenance_tree(ancestor_anchor_id, action, created_at, depth) AS (
    SELECT old_anchor_id, action, created_at, 1
    FROM block_lineage
    WHERE entity_type = p_entity_type AND entity_id = p_entity_id AND new_anchor_id = p_anchor_id
    UNION ALL
    SELECT bl.old_anchor_id, bl.action, bl.created_at, pt.depth + 1
    FROM block_lineage bl
    JOIN provenance_tree pt ON bl.new_anchor_id = pt.ancestor_anchor_id
    WHERE bl.entity_type = p_entity_type AND bl.entity_id = p_entity_id AND pt.depth < 10
)
SELECT * FROM provenance_tree ORDER BY depth ASC;
$$;


--
-- Name: move_content_node(uuid, uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.move_content_node(p_node_id uuid, p_new_parent_id uuid, p_new_order integer DEFAULT NULL::integer) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
DECLARE
    v_entity_id UUID;
    v_old_parent_id UUID;
    v_old_path LTREE;
    v_new_parent_entity_id UUID;
    v_new_parent_path LTREE;
    v_new_path LTREE;
    v_new_depth INTEGER;
    v_depth_delta INTEGER;
    v_lock_key BIGINT;
    v_final_order INTEGER;
BEGIN
    PERFORM set_config('entity.tree_move_in_progress', 'on', true);

    BEGIN
        SELECT entity_id, parent_id, path
          INTO v_entity_id, v_old_parent_id, v_old_path
          FROM content_nodes
         WHERE id = p_node_id
           FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'العقدة المراد نقلها غير موجودة: %', p_node_id USING ERRCODE = 'P0002';
        END IF;

        -- قفل شجرة الأصل لمنع تضارب تعديل المسارات المتزامن.
        v_lock_key := fn_generate_entity_lock_key('content_node_tree', v_entity_id);
        PERFORM pg_advisory_xact_lock(v_lock_key);

        IF p_new_parent_id IS NOT NULL THEN
            SELECT entity_id, path
              INTO v_new_parent_entity_id, v_new_parent_path
              FROM content_nodes
             WHERE id = p_new_parent_id
               FOR UPDATE;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'العقدة الأب المحددة غير موجودة: %', p_new_parent_id USING ERRCODE = 'P0002';
            END IF;

            IF v_entity_id <> v_new_parent_entity_id THEN
                RAISE EXCEPTION 'لا يمكن نقل العقدة إلى أصل مختلف' USING ERRCODE = 'check_violation';
            END IF;

            IF v_new_parent_path IS NULL THEN
                RAISE EXCEPTION 'مسار العقدة الأب % فارغ (NULL)؛ لا يمكن احتساب مسار العقدة المنقولة.', p_new_parent_id USING ERRCODE = 'check_violation';
            END IF;

            IF v_old_path IS NOT NULL AND v_new_parent_path <@ v_old_path THEN
                RAISE EXCEPTION 'لا يمكن نقل العقدة لتكون ابناً لأحد فروعها التابعة (دورة مفرغة)' USING ERRCODE = 'check_violation';
            END IF;

            v_new_path := v_new_parent_path || replace(p_node_id::text, '-', '_')::ltree;
        ELSE
            v_new_path := replace(p_node_id::text, '-', '_')::ltree;
        END IF;

        v_new_depth := nlevel(v_new_path) - 1;

        IF p_new_order IS NULL THEN
            SELECT COALESCE(MAX("order"), -1) + 1
              INTO v_final_order
              FROM content_nodes
             WHERE entity_id = v_entity_id
               AND ((p_new_parent_id IS NULL AND parent_id IS NULL) OR parent_id = p_new_parent_id);
        ELSE
            v_final_order := p_new_order;
        END IF;

        -- إعادة الترتيب دون تغيير الأب: يتغير الترتيب فقط دون مساس بالمسار والعمق.
        IF v_old_parent_id IS NOT DISTINCT FROM p_new_parent_id THEN
            UPDATE content_nodes
               SET parent_id = p_new_parent_id,
                   "order" = v_final_order,
                   updated_at = NOW()
             WHERE id = p_node_id;

            PERFORM set_config('entity.tree_move_in_progress', 'off', true);
            RETURN;
        END IF;

        UPDATE content_nodes
           SET parent_id = p_new_parent_id,
               path = v_new_path,
               depth = v_new_depth,
               "order" = v_final_order,
               updated_at = NOW()
         WHERE id = p_node_id;

        -- إعادة كتابة مسارات الشجرة الفرعية وأعماقها ذرياً.
        IF v_old_path IS NOT NULL THEN
            v_depth_delta := v_new_depth - (nlevel(v_old_path) - 1);

            UPDATE content_nodes
               SET path = v_new_path || subpath(path, nlevel(v_old_path)),
                   depth = depth + v_depth_delta,
                   updated_at = NOW()
             WHERE entity_id = v_entity_id
               AND path <@ v_old_path
               AND id <> p_node_id;
        END IF;

        -- الأب القديم ورقة فقط إذا لم يبق له أي أبناء فيزيائيين (بمن فيهم المحذوفون ناعماً).
        IF v_old_parent_id IS NOT NULL THEN
            UPDATE content_nodes AS parent
               SET is_leaf = NOT EXISTS (
                   SELECT 1
                     FROM content_nodes AS child
                    WHERE child.parent_id = parent.id
               )
             WHERE parent.id = v_old_parent_id;
        END IF;

        IF p_new_parent_id IS NOT NULL THEN
            UPDATE content_nodes
               SET is_leaf = FALSE
             WHERE id = p_new_parent_id
               AND is_leaf IS DISTINCT FROM FALSE;
        END IF;

        PERFORM set_config('entity.tree_move_in_progress', 'off', true);
    EXCEPTION
        WHEN OTHERS THEN
            PERFORM set_config('entity.tree_move_in_progress', 'off', true);
            RAISE;
    END;
END;
$$;


--
-- Name: normalize_arabic_text(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.normalize_arabic_text(input_text text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $_$
SELECT regexp_replace(
           regexp_replace(
               regexp_replace(COALESCE($1, ''), '[ًٌٍَُِّْـ]', '', 'g'),
               '[إأآا]', 'ا', 'g'),
           '[ىي]', 'ي', 'g');
$_$;


--
-- Name: trg_assign_node_revision_version(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.trg_assign_node_revision_version() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
BEGIN
    IF NEW.version_number IS NULL OR NEW.version_number <= 0 THEN
        SELECT COALESCE(MAX(version_number), 0) + 1 INTO NEW.version_number
        FROM node_revisions
        WHERE node_id = NEW.node_id;
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: trg_auto_reconcile_knowledge_links(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.trg_auto_reconcile_knowledge_links() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
BEGIN
    UPDATE knowledge_links SET source_anchor_id = NEW.new_anchor_id
    WHERE source_type = NEW.entity_type AND source_id = NEW.entity_id
      AND source_anchor_id = NEW.old_anchor_id AND deleted_at IS NULL;

    UPDATE knowledge_links SET target_anchor_id = NEW.new_anchor_id
    WHERE target_type = NEW.entity_type AND target_id = NEW.entity_id
      AND target_anchor_id = NEW.old_anchor_id AND deleted_at IS NULL;

    RETURN NEW;
END;
$$;


--
-- Name: trg_prevent_cyclic_block_lineage(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.trg_prevent_cyclic_block_lineage() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
DECLARE
    v_cycle BOOLEAN := FALSE;
BEGIN
    IF NEW.old_anchor_id = NEW.new_anchor_id THEN
        RAISE EXCEPTION 'لا يمكن تسجيل نسب ذاتي لذرة واحدة' USING ERRCODE = 'check_violation';
    END IF;

    WITH RECURSIVE ancestry(ancestor_id, descendant_id) AS (
        SELECT old_anchor_id, new_anchor_id
        FROM block_lineage
        WHERE entity_type = NEW.entity_type AND entity_id = NEW.entity_id
        UNION ALL
        SELECT a.ancestor_id, l.new_anchor_id
        FROM block_lineage l
        JOIN ancestry a ON l.old_anchor_id = a.descendant_id
        WHERE l.entity_type = NEW.entity_type AND l.entity_id = NEW.entity_id
    )
    SELECT EXISTS (
        SELECT 1 FROM ancestry
        WHERE ancestor_id = NEW.new_anchor_id AND descendant_id = NEW.old_anchor_id
    ) INTO v_cycle;

    IF v_cycle THEN
        RAISE EXCEPTION 'رصدت علاقة نسب دائرية؛ يمنع غرسها حسب ADR-012'
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: trg_sync_category_path(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.trg_sync_category_path() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
DECLARE
    parent_path LTREE;
    clean_slug TEXT;
BEGIN
    clean_slug := replace(replace(NEW.slug, '-', '_'), '.', '_');
    IF NEW.parent_id IS NULL THEN
        NEW.path := text2ltree(clean_slug);
        NEW.depth := 0;
    ELSE
        SELECT path, depth INTO parent_path, NEW.depth FROM categories WHERE id = NEW.parent_id;
        IF parent_path IS NOT NULL THEN
            NEW.path := parent_path || text2ltree(clean_slug);
            NEW.depth := COALESCE(NEW.depth, 0) + 1;
        ELSE
            NEW.path := text2ltree(clean_slug);
            NEW.depth := 0;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: activities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activities (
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


--
-- Name: TABLE activities; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.activities IS 'النشاطات';


--
-- Name: COLUMN activities.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.id IS 'المعرّف';


--
-- Name: COLUMN activities.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.entity_type IS 'نوع الكيان';


--
-- Name: COLUMN activities.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN activities.activity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.activity_type IS 'نوع النشاط';


--
-- Name: COLUMN activities.batch_uuid; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.batch_uuid IS 'معرّف الحزمة';


--
-- Name: COLUMN activities.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.description IS 'الوصف';


--
-- Name: COLUMN activities.changes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.changes IS 'لقطة الفوارق';


--
-- Name: COLUMN activities.ip_address; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.ip_address IS 'عنوان IP';


--
-- Name: COLUMN activities.user_agent; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.user_agent IS 'بيئة المتصفح';


--
-- Name: COLUMN activities.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.activities.created_at IS 'تاريخ الإنشاء';


--
-- Name: agent_conversation_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_conversation_messages (
    id character varying(36) NOT NULL,
    conversation_id character varying(36) NOT NULL,
    participant_type character varying(255),
    participant_id uuid,
    agent character varying(255) NOT NULL,
    role character varying(25) NOT NULL,
    content text NOT NULL,
    attachments text NOT NULL,
    steps text NOT NULL,
    usage text NOT NULL,
    meta text NOT NULL,
    status character varying(25) NOT NULL,
    created_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone
);


--
-- Name: agent_conversations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.agent_conversations (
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


--
-- Name: ai_usage_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_usage_logs (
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


--
-- Name: audios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audios (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    title character varying(500) NOT NULL,
    subtitle character varying(500),
    slug character varying(255) NOT NULL,
    code character varying(50),
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    is_restricted boolean DEFAULT false NOT NULL,
    content_type character varying(50) DEFAULT 'lecture'::character varying NOT NULL,
    speaker character varying(255),
    series_id uuid,
    episode_number integer,
    event_name character varying(255),
    recording_date date,
    recording_hijri_year integer,
    recording_location character varying(255),
    recording_city character varying(100),
    recording_country character varying(100),
    duration_ms bigint DEFAULT '0'::bigint NOT NULL,
    file_path character varying(1000),
    cover_path character varying(1000),
    stream_url character varying(1000),
    external_id character varying(255),
    file_size_bytes bigint DEFAULT '0'::bigint NOT NULL,
    format character varying(20) DEFAULT 'mp3'::character varying NOT NULL,
    bitrate integer,
    sample_rate integer,
    channels character varying(20) DEFAULT 'mono'::character varying NOT NULL,
    file_checksum character(64),
    waveform_data jsonb,
    transcription_status character varying(30) DEFAULT 'not_started'::character varying NOT NULL,
    transcriber_id uuid,
    transcription_completed_at timestamp(6) with time zone,
    segments_count integer DEFAULT 0 NOT NULL,
    book_id uuid,
    language_id uuid,
    abstract text,
    description text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    license_type character varying(50) DEFAULT 'public_domain'::character varying NOT NULL,
    copyright_status character varying(50) DEFAULT 'unknown'::character varying NOT NULL,
    created_by uuid,
    is_featured boolean DEFAULT false NOT NULL,
    views_count integer DEFAULT 0 NOT NULL,
    plays_count integer DEFAULT 0 NOT NULL,
    downloads_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_audios_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'transcribed'::character varying, 'verified'::character varying, 'revised'::character varying, 'curriculum'::character varying, 'published'::character varying])::text[]))),
    CONSTRAINT chk_audios_transcription CHECK (((transcription_status)::text = ANY ((ARRAY['not_started'::character varying, 'in_progress'::character varying, 'reviewed'::character varying, 'final'::character varying])::text[])))
);


--
-- Name: TABLE audios; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.audios IS 'الصوتيات';


--
-- Name: COLUMN audios.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.id IS 'المعرّف';


--
-- Name: COLUMN audios.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN audios.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN audios.title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.title IS 'اسم الملف';


--
-- Name: COLUMN audios.subtitle; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.subtitle IS 'العنوان الفرعي';


--
-- Name: COLUMN audios.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.slug IS 'المعرف النصي';


--
-- Name: COLUMN audios.code; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.code IS 'الرمز التحقيقي';


--
-- Name: COLUMN audios.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.status IS 'حالة التسجيل';


--
-- Name: COLUMN audios.is_restricted; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.is_restricted IS 'الكيان مقيد ويحتاج صلاحية استعراض خاصة';


--
-- Name: COLUMN audios.content_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.content_type IS 'نوع المحتوى';


--
-- Name: COLUMN audios.speaker; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.speaker IS 'المتحدث';


--
-- Name: COLUMN audios.episode_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.episode_number IS 'رقم الحلقة';


--
-- Name: COLUMN audios.event_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.event_name IS 'اسم الفعالية';


--
-- Name: COLUMN audios.recording_date; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.recording_date IS 'تاريخ التسجيل';


--
-- Name: COLUMN audios.recording_hijri_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.recording_hijri_year IS 'سنة التسجيل';


--
-- Name: COLUMN audios.recording_location; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.recording_location IS 'مكان التسجيل';


--
-- Name: COLUMN audios.recording_city; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.recording_city IS 'مدينة التسجيل';


--
-- Name: COLUMN audios.recording_country; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.recording_country IS 'دولة التسجيل';


--
-- Name: COLUMN audios.duration_ms; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.duration_ms IS 'المدة';


--
-- Name: COLUMN audios.file_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.file_path IS 'مسار الملف';


--
-- Name: COLUMN audios.cover_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.cover_path IS 'مسار الغلاف';


--
-- Name: COLUMN audios.stream_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.stream_url IS 'رابط البث';


--
-- Name: COLUMN audios.external_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.external_id IS 'معرّف المنصة';


--
-- Name: COLUMN audios.file_size_bytes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.file_size_bytes IS 'حجم الملف';


--
-- Name: COLUMN audios.format; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.format IS 'صيغة الملف';


--
-- Name: COLUMN audios.bitrate; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.bitrate IS 'معدل البت';


--
-- Name: COLUMN audios.sample_rate; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.sample_rate IS 'معدل العينات';


--
-- Name: COLUMN audios.channels; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.channels IS 'عدد القنوات';


--
-- Name: COLUMN audios.file_checksum; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.file_checksum IS 'بصمة الملف';


--
-- Name: COLUMN audios.waveform_data; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.waveform_data IS 'القمم الترددية';


--
-- Name: COLUMN audios.transcription_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.transcription_status IS 'حالة التفريغ';


--
-- Name: COLUMN audios.transcription_completed_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.transcription_completed_at IS 'اكتمال التفريغ';


--
-- Name: COLUMN audios.segments_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.segments_count IS 'عدد المقاطع';


--
-- Name: COLUMN audios.abstract; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.abstract IS 'المستخلص';


--
-- Name: COLUMN audios.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.description IS 'الوصف';


--
-- Name: COLUMN audios.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN audios.license_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.license_type IS 'نوع الترخيص';


--
-- Name: COLUMN audios.copyright_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.copyright_status IS 'حالة حقوق';


--
-- Name: COLUMN audios.is_featured; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.is_featured IS 'التسجيل مميز';


--
-- Name: COLUMN audios.views_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.views_count IS 'عدد المشاهدات';


--
-- Name: COLUMN audios.plays_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.plays_count IS 'عدد الاستماعات';


--
-- Name: COLUMN audios.downloads_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.downloads_count IS 'عدد التنزيلات';


--
-- Name: COLUMN audios.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN audios.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN audios.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.audios.deleted_at IS 'ختم الحذف';


--
-- Name: audios_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.audios_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: audios_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.audios_serial_number_seq OWNED BY public.audios.serial_number;


--
-- Name: authorables; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.authorables (
    author_id uuid NOT NULL,
    authorable_type character varying(50) NOT NULL,
    authorable_id uuid NOT NULL,
    is_primary boolean DEFAULT true NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE authorables; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.authorables IS 'جسر ربط';


--
-- Name: COLUMN authorables.author_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authorables.author_id IS 'المؤلف';


--
-- Name: COLUMN authorables.authorable_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authorables.authorable_type IS 'نوع الأصل';


--
-- Name: COLUMN authorables.authorable_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authorables.authorable_id IS 'معرف الأصل';


--
-- Name: COLUMN authorables.is_primary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authorables.is_primary IS 'المؤلف الرئيسي';


--
-- Name: COLUMN authorables.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authorables.created_at IS 'تاريخ الإنشاء';


--
-- Name: authors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.authors (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    full_name character varying(500) NOT NULL,
    famous_name character varying(255) NOT NULL,
    kunya character varying(100),
    laqab character varying(100),
    nisba character varying(255),
    slug character varying(255) NOT NULL,
    birth_hijri_year integer,
    death_hijri_year integer,
    birth_gregorian_year integer,
    death_gregorian_year integer,
    century_hijri smallint,
    madhab character varying(100),
    original_region character varying(255),
    bio text,
    viaf_id character varying(50),
    wikidata_id character varying(50),
    is_verified boolean DEFAULT false NOT NULL,
    avatar_path character varying(1000),
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_authors_century CHECK (((century_hijri IS NULL) OR ((century_hijri >= 1) AND (century_hijri <= 15))))
);


--
-- Name: TABLE authors; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.authors IS 'الأعلام';


--
-- Name: COLUMN authors.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.id IS 'المعرّف';


--
-- Name: COLUMN authors.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN authors.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN authors.full_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.full_name IS 'الاسم والنسب';


--
-- Name: COLUMN authors.famous_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.famous_name IS 'الاسم المشهور';


--
-- Name: COLUMN authors.kunya; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.kunya IS 'الكنية';


--
-- Name: COLUMN authors.laqab; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.laqab IS 'اللقب';


--
-- Name: COLUMN authors.nisba; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.nisba IS 'النسبة';


--
-- Name: COLUMN authors.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.slug IS 'المعرف النصي';


--
-- Name: COLUMN authors.birth_hijri_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.birth_hijri_year IS 'سنة الولادة';


--
-- Name: COLUMN authors.death_hijri_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.death_hijri_year IS 'سنة الوفاة';


--
-- Name: COLUMN authors.birth_gregorian_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.birth_gregorian_year IS 'سنة الولادة';


--
-- Name: COLUMN authors.death_gregorian_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.death_gregorian_year IS 'سنة الوفاة';


--
-- Name: COLUMN authors.century_hijri; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.century_hijri IS 'القرن الهجري';


--
-- Name: COLUMN authors.madhab; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.madhab IS 'المذهب الفقهي';


--
-- Name: COLUMN authors.original_region; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.original_region IS 'الإقليم';


--
-- Name: COLUMN authors.bio; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.bio IS 'الترجمة';


--
-- Name: COLUMN authors.viaf_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.viaf_id IS 'المعرف الدولي';


--
-- Name: COLUMN authors.wikidata_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.wikidata_id IS 'المعرف العالمي';


--
-- Name: COLUMN authors.is_verified; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.is_verified IS 'الضبط الاستنادي';


--
-- Name: COLUMN authors.avatar_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.avatar_path IS 'مسار الصورة';


--
-- Name: COLUMN authors.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN authors.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN authors.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN authors.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.authors.deleted_at IS 'ختم الحذف';


--
-- Name: authors_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.authors_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: authors_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.authors_serial_number_seq OWNED BY public.authors.serial_number;


--
-- Name: block_lineage; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.block_lineage (
    id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id character varying(100) NOT NULL,
    old_anchor_id character varying(100) NOT NULL,
    new_anchor_id character varying(100),
    action character varying(30) NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE block_lineage; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.block_lineage IS 'أنساب الذرات';


--
-- Name: COLUMN block_lineage.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.block_lineage.id IS 'المعرّف';


--
-- Name: COLUMN block_lineage.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.block_lineage.entity_type IS 'نوع الكيان';


--
-- Name: COLUMN block_lineage.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.block_lineage.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN block_lineage.old_anchor_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.block_lineage.old_anchor_id IS 'معرف الذرة';


--
-- Name: COLUMN block_lineage.new_anchor_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.block_lineage.new_anchor_id IS 'معرف الذرة';


--
-- Name: COLUMN block_lineage.action; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.block_lineage.action IS 'نوع العملية';


--
-- Name: COLUMN block_lineage.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.block_lineage.created_at IS 'تاريخ النسب';


--
-- Name: book_topic; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.book_topic (
    book_id uuid NOT NULL,
    topic_id uuid NOT NULL
);


--
-- Name: TABLE book_topic; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.book_topic IS 'جسر ربط';


--
-- Name: bookables; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bookables (
    booker_id uuid NOT NULL,
    bookable_type character varying(50) NOT NULL,
    bookable_id uuid NOT NULL,
    role character varying(50) NOT NULL,
    order_index integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_bookables_role CHECK (((role)::text = ANY ((ARRAY['contributor'::character varying, 'investigator'::character varying, 'scribe'::character varying, 'translator'::character varying, 'reviser'::character varying, 'reader'::character varying, 'commentator'::character varying, 'preface_writer'::character varying])::text[])))
);


--
-- Name: TABLE bookables; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.bookables IS 'جسر ربط';


--
-- Name: COLUMN bookables.booker_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookables.booker_id IS 'المساهم';


--
-- Name: COLUMN bookables.bookable_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookables.bookable_type IS 'نوع الأصل';


--
-- Name: COLUMN bookables.bookable_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookables.bookable_id IS 'معرف الأصل';


--
-- Name: COLUMN bookables.role; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookables.role IS 'دور المساهم';


--
-- Name: COLUMN bookables.order_index; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookables.order_index IS 'ترتيب المساهم';


--
-- Name: COLUMN bookables.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookables.created_at IS 'تاريخ الإنشاء';


--
-- Name: bookers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bookers (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    name character varying(255) NOT NULL,
    full_name character varying(500),
    slug character varying(255) NOT NULL,
    type character varying(50) DEFAULT 'person'::character varying NOT NULL,
    death_hijri_year integer,
    country character varying(100),
    bio text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_bookers_type CHECK (((type)::text = ANY ((ARRAY['person'::character varying, 'organization'::character varying, 'committee'::character varying, 'academy'::character varying])::text[])))
);


--
-- Name: TABLE bookers; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.bookers IS 'المحققون';


--
-- Name: COLUMN bookers.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.id IS 'المعرّف';


--
-- Name: COLUMN bookers.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN bookers.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN bookers.name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.name IS 'الاسم';


--
-- Name: COLUMN bookers.full_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.full_name IS 'الاسم الكامل';


--
-- Name: COLUMN bookers.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.slug IS 'المعرف النصي';


--
-- Name: COLUMN bookers.type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.type IS 'نوع المساهم';


--
-- Name: COLUMN bookers.death_hijri_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.death_hijri_year IS 'سنة الوفاة';


--
-- Name: COLUMN bookers.country; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.country IS 'الدولة';


--
-- Name: COLUMN bookers.bio; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.bio IS 'الترجمة';


--
-- Name: COLUMN bookers.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN bookers.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN bookers.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN bookers.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.bookers.deleted_at IS 'ختم الحذف';


--
-- Name: bookers_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bookers_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bookers_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bookers_serial_number_seq OWNED BY public.bookers.serial_number;


--
-- Name: books; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.books (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    title character varying(500) NOT NULL,
    subtitle character varying(500),
    original_title character varying(500),
    slug character varying(255) NOT NULL,
    isbn character varying(20),
    author character varying(255),
    author_death_hijri_year integer,
    volumes_count integer DEFAULT 1 NOT NULL,
    pages_count integer DEFAULT 0 NOT NULL,
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    is_restricted boolean DEFAULT false NOT NULL,
    original_language_id uuid,
    translation_language_id uuid,
    ddc_number character varying(50),
    lc_classification character varying(50),
    abstract text,
    description text,
    cover_path character varying(1000),
    file_path character varying(1000),
    license_type character varying(50) DEFAULT 'public_domain'::character varying NOT NULL,
    copyright_status character varying(50) DEFAULT 'unknown'::character varying NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    reviewed_by uuid,
    reviewed_at timestamp(6) with time zone,
    is_featured boolean DEFAULT false NOT NULL,
    views_count integer DEFAULT 0 NOT NULL,
    citations_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_books_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'transcribed'::character varying, 'verified'::character varying, 'revised'::character varying, 'curriculum'::character varying, 'scholarly'::character varying, 'published'::character varying])::text[])))
);


--
-- Name: TABLE books; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.books IS 'المصنفات';


--
-- Name: COLUMN books.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.id IS 'المعرّف';


--
-- Name: COLUMN books.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN books.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN books.title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.title IS 'العنوان';


--
-- Name: COLUMN books.subtitle; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.subtitle IS 'العنوان الفرعي';


--
-- Name: COLUMN books.original_title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.original_title IS 'العنوان الأصلي';


--
-- Name: COLUMN books.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.slug IS 'المعرف النصي';


--
-- Name: COLUMN books.isbn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.isbn IS 'الرقم الدولي';


--
-- Name: COLUMN books.author; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.author IS 'كاش نصي';


--
-- Name: COLUMN books.author_death_hijri_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.author_death_hijri_year IS 'سنة الوفاة';


--
-- Name: COLUMN books.volumes_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.volumes_count IS 'عدد المجلدات';


--
-- Name: COLUMN books.pages_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.pages_count IS 'عدد الصفحات';


--
-- Name: COLUMN books.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.status IS 'حالة المصنف';


--
-- Name: COLUMN books.is_restricted; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.is_restricted IS 'الكيان مقيد ويحتاج صلاحية استعراض خاصة';


--
-- Name: COLUMN books.ddc_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.ddc_number IS 'رقم تصنيف';


--
-- Name: COLUMN books.lc_classification; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.lc_classification IS 'تصنيف مكتبة';


--
-- Name: COLUMN books.abstract; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.abstract IS 'المستخلص العلمي';


--
-- Name: COLUMN books.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.description IS 'الوصف';


--
-- Name: COLUMN books.cover_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.cover_path IS 'مسار الغلاف';


--
-- Name: COLUMN books.file_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.file_path IS 'مسار الملف';


--
-- Name: COLUMN books.license_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.license_type IS 'نوع الترخيص';


--
-- Name: COLUMN books.copyright_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.copyright_status IS 'حالة حقوق';


--
-- Name: COLUMN books.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN books.reviewed_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.reviewed_at IS 'تاريخ المراجعة';


--
-- Name: COLUMN books.is_featured; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.is_featured IS 'المصنف مميز';


--
-- Name: COLUMN books.views_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.views_count IS 'عدد المشاهدات';


--
-- Name: COLUMN books.citations_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.citations_count IS 'عدد الاستشهادات';


--
-- Name: COLUMN books.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN books.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN books.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.books.deleted_at IS 'ختم الحذف';


--
-- Name: books_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.books_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: books_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.books_serial_number_seq OWNED BY public.books.serial_number;


--
-- Name: cache; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cache (
    key character varying(255) NOT NULL,
    value text NOT NULL,
    expiration integer NOT NULL
);


--
-- Name: cache_locks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cache_locks (
    key character varying(255) NOT NULL,
    owner character varying(255) NOT NULL,
    expiration integer NOT NULL
);


--
-- Name: categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categories (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    description text,
    parent_id uuid,
    depth smallint DEFAULT '0'::smallint NOT NULL,
    order_index integer DEFAULT 0 NOT NULL,
    icon character varying(100),
    color character varying(50),
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    path public.ltree
);


--
-- Name: TABLE categories; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.categories IS 'شجرة التصنيف';


--
-- Name: COLUMN categories.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.id IS 'المعرّف';


--
-- Name: COLUMN categories.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.serial_number IS 'المعرّف التسلسلي';


--
-- Name: COLUMN categories.name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.name IS 'الاسم';


--
-- Name: COLUMN categories.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.slug IS 'المعرف النصي';


--
-- Name: COLUMN categories.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.description IS 'الوصف';


--
-- Name: COLUMN categories.parent_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.parent_id IS 'التصنيف الأب';


--
-- Name: COLUMN categories.depth; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.depth IS 'عمق التصنيف';


--
-- Name: COLUMN categories.order_index; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.order_index IS 'ترتيب الظهور';


--
-- Name: COLUMN categories.icon; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.icon IS 'أيقونة التصنيف';


--
-- Name: COLUMN categories.color; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.color IS 'شفرة اللون';


--
-- Name: COLUMN categories.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN categories.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN categories.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.deleted_at IS 'ختم الحذف';


--
-- Name: COLUMN categories.path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categories.path IS 'المسار الطوبولوجي';


--
-- Name: categories_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.categories_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: categories_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.categories_serial_number_seq OWNED BY public.categories.serial_number;


--
-- Name: categorizables; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categorizables (
    category_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE categorizables; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.categorizables IS 'جسر ربط';


--
-- Name: COLUMN categorizables.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categorizables.entity_type IS 'نوع الكيان';


--
-- Name: COLUMN categorizables.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categorizables.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN categorizables.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.categorizables.created_at IS 'تاريخ الإنشاء';


--
-- Name: collectables; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.collectables (
    collection_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    order_column integer DEFAULT 0 NOT NULL,
    added_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE collectables; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.collectables IS 'جسر ربط';


--
-- Name: COLUMN collectables.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collectables.entity_type IS 'نوع الكيان';


--
-- Name: COLUMN collectables.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collectables.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN collectables.order_column; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collectables.order_column IS 'ترتيب الكيان';


--
-- Name: COLUMN collectables.added_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collectables.added_at IS 'تاريخ الإضافة';


--
-- Name: collections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.collections (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    user_id uuid,
    name character varying(255) NOT NULL,
    slug character varying(255),
    description text,
    is_public boolean DEFAULT false NOT NULL,
    items_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone
);


--
-- Name: TABLE collections; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.collections IS 'المجموعات المختارة';


--
-- Name: COLUMN collections.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.id IS 'المعرّف';


--
-- Name: COLUMN collections.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN collections.name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.name IS 'اسم المجموعة';


--
-- Name: COLUMN collections.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.slug IS 'المعرف النصي';


--
-- Name: COLUMN collections.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.description IS 'الوصف';


--
-- Name: COLUMN collections.is_public; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.is_public IS 'نوع المجموعة';


--
-- Name: COLUMN collections.items_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.items_count IS 'عدد المواد';


--
-- Name: COLUMN collections.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN collections.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN collections.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.collections.deleted_at IS 'ختم الحذف';


--
-- Name: collections_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.collections_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: collections_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.collections_serial_number_seq OWNED BY public.collections.serial_number;


--
-- Name: comments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.comments (
    id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    anchor_id character varying(100),
    user_id uuid NOT NULL,
    parent_id uuid,
    content text NOT NULL,
    status character varying(20) DEFAULT 'approved'::character varying NOT NULL,
    is_internal boolean DEFAULT false NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_comments_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying, 'flagged'::character varying])::text[])))
);


--
-- Name: TABLE comments; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.comments IS 'التعليقات';


--
-- Name: COLUMN comments.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.id IS 'المعرّف';


--
-- Name: COLUMN comments.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.entity_type IS 'نوع الكيان';


--
-- Name: COLUMN comments.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN comments.anchor_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.anchor_id IS 'المعرف الذري';


--
-- Name: COLUMN comments.parent_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.parent_id IS 'التعليق الأب';


--
-- Name: COLUMN comments.content; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.content IS 'نص التعليق';


--
-- Name: COLUMN comments.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.status IS 'حالة التعليق';


--
-- Name: COLUMN comments.is_internal; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.is_internal IS 'ملاحظة داخلية';


--
-- Name: COLUMN comments.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN comments.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN comments.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.comments.deleted_at IS 'ختم الحذف';


--
-- Name: content_chunks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.content_chunks (
    id uuid NOT NULL,
    content_node_id uuid NOT NULL,
    entity_type character varying(255) NOT NULL,
    entity_id uuid NOT NULL,
    chunk_index integer NOT NULL,
    hierarchy_path text,
    content text NOT NULL,
    normalized_content text NOT NULL,
    search_vector tsvector,
    embedding public.vector(1536),
    estimated_tokens integer DEFAULT 0 NOT NULL,
    embedding_model character varying(100),
    content_hash character varying(64) NOT NULL,
    metadata jsonb,
    created_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone
);


--
-- Name: content_nodes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.content_nodes (
    id uuid NOT NULL,
    canonical_urn character varying(255),
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    parent_id uuid,
    depth integer DEFAULT 0 NOT NULL,
    is_leaf boolean DEFAULT false NOT NULL,
    type character varying(50) NOT NULL,
    title character varying(500) NOT NULL,
    slug character varying(255) NOT NULL,
    "order" integer DEFAULT 0 NOT NULL,
    folio_number integer,
    folio_side character varying(5),
    page_number integer,
    start_ms bigint,
    end_ms bigint,
    word_count integer DEFAULT 0 NOT NULL,
    char_count integer DEFAULT 0 NOT NULL,
    reading_time_minutes numeric(5,1) DEFAULT '0'::numeric NOT NULL,
    content_hash character(64),
    content_html text,
    plain_text text,
    content_json jsonb,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    transcription_status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    is_manually_edited boolean DEFAULT false NOT NULL,
    last_editor_id uuid,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    path public.ltree NOT NULL,
    CONSTRAINT chk_book_no_page_row CHECK ((NOT (((entity_type)::text = 'book'::text) AND ((type)::text = 'page'::text)))),
    CONSTRAINT chk_content_node_type CHECK (((((entity_type)::text = 'book'::text) AND ((type)::text = ANY ((ARRAY['sub-book'::character varying, 'volume'::character varying, 'part'::character varying, 'bab'::character varying, 'chapter'::character varying])::text[]))) OR (((entity_type)::text = 'manuscript'::text) AND ((type)::text = ANY ((ARRAY['folio'::character varying, 'page'::character varying])::text[]))) OR (((entity_type)::text = 'audio'::text) AND ((type)::text = 'segment'::text)) OR (((entity_type)::text = 'video'::text) AND ((type)::text = ANY ((ARRAY['segment'::character varying, 'scene'::character varying])::text[]))))),
    CONSTRAINT chk_content_nodes_depth_non_negative CHECK ((depth >= 0)),
    CONSTRAINT chk_content_nodes_path_depth CHECK ((depth = (public.nlevel(path) - 1))),
    CONSTRAINT chk_entity_type CHECK (((entity_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying])::text[]))),
    CONSTRAINT chk_folio_number CHECK (((folio_number IS NULL) OR (folio_number > 0))),
    CONSTRAINT chk_folio_side CHECK (((folio_side IS NULL) OR ((folio_side)::text = ANY ((ARRAY['a'::character varying, 'b'::character varying, 'recto'::character varying, 'verso'::character varying])::text[])))),
    CONSTRAINT chk_no_section_row CHECK (((type)::text <> ALL ((ARRAY['section'::character varying, 'qism'::character varying])::text[]))),
    CONSTRAINT chk_page_number CHECK (((page_number IS NULL) OR (page_number > 0))),
    CONSTRAINT chk_time_range CHECK (((start_ms IS NULL) OR (end_ms IS NULL) OR (start_ms <= end_ms))),
    CONSTRAINT chk_transcription_status CHECK (((transcription_status)::text = ANY ((ARRAY['draft'::character varying, 'in_progress'::character varying, 'transcribed'::character varying, 'verified'::character varying, 'published'::character varying])::text[])))
);


--
-- Name: TABLE content_nodes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.content_nodes IS 'العقد';


--
-- Name: COLUMN content_nodes.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.id IS 'المعرّف';


--
-- Name: COLUMN content_nodes.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN content_nodes.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.entity_type IS 'نوع الأصل';


--
-- Name: COLUMN content_nodes.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.entity_id IS 'معرف الأصل';


--
-- Name: COLUMN content_nodes.parent_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.parent_id IS 'العقدة الأب';


--
-- Name: COLUMN content_nodes.depth; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.depth IS 'عمق العقدة';


--
-- Name: COLUMN content_nodes.is_leaf; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.is_leaf IS 'عقدة ورقة';


--
-- Name: COLUMN content_nodes.type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.type IS 'نوع العقدة';


--
-- Name: COLUMN content_nodes.title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.title IS 'العنوان';


--
-- Name: COLUMN content_nodes.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.slug IS 'المعرف النصي';


--
-- Name: COLUMN content_nodes."order"; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes."order" IS 'ترتيب العقدة';


--
-- Name: COLUMN content_nodes.folio_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.folio_number IS 'رقم اللوحة';


--
-- Name: COLUMN content_nodes.folio_side; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.folio_side IS 'وجه اللوحة';


--
-- Name: COLUMN content_nodes.page_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.page_number IS 'ترقيم الصفحة';


--
-- Name: COLUMN content_nodes.start_ms; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.start_ms IS 'بداية الفترة';


--
-- Name: COLUMN content_nodes.end_ms; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.end_ms IS 'نهاية الفترة';


--
-- Name: COLUMN content_nodes.word_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.word_count IS 'عدد الكلمات';


--
-- Name: COLUMN content_nodes.char_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.char_count IS 'عدد الحروف';


--
-- Name: COLUMN content_nodes.reading_time_minutes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.reading_time_minutes IS 'زمن القراءة';


--
-- Name: COLUMN content_nodes.content_hash; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.content_hash IS 'بصمة المحتوى';


--
-- Name: COLUMN content_nodes.content_html; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.content_html IS 'المتن الجاهز';


--
-- Name: COLUMN content_nodes.plain_text; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.plain_text IS 'النص المجرد';


--
-- Name: COLUMN content_nodes.content_json; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.content_json IS 'شجرة المحرر';


--
-- Name: COLUMN content_nodes.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN content_nodes.transcription_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.transcription_status IS 'حالة التفريغ';


--
-- Name: COLUMN content_nodes.is_manually_edited; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.is_manually_edited IS 'تحرير يدوي';


--
-- Name: COLUMN content_nodes.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN content_nodes.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN content_nodes.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.deleted_at IS 'ختم الحذف';


--
-- Name: COLUMN content_nodes.path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.content_nodes.path IS 'المسار الهرمي';


--
-- Name: deletions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deletions (
    id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    user_id uuid,
    reason text,
    snapshot_data jsonb NOT NULL,
    deleted_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE deletions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.deletions IS 'الحذف';


--
-- Name: COLUMN deletions.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.deletions.id IS 'المعرّف';


--
-- Name: COLUMN deletions.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.deletions.entity_type IS 'نوع الكيان';


--
-- Name: COLUMN deletions.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.deletions.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN deletions.reason; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.deletions.reason IS 'مسوغ الحذف';


--
-- Name: COLUMN deletions.snapshot_data; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.deletions.snapshot_data IS 'وثيقة الكيان';


--
-- Name: COLUMN deletions.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.deletions.deleted_at IS 'تاريخ الحذف';


--
-- Name: document_locks; Type: TABLE; Schema: public; Owner: -
--

CREATE UNLOGGED TABLE public.document_locks (
    id bigint NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    user_id uuid NOT NULL,
    lock_token character varying(100) NOT NULL,
    locked_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at timestamp(6) with time zone NOT NULL,
    created_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone
);


--
-- Name: TABLE document_locks; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.document_locks IS 'أقفال تحرير المستند الكامل (Full View)';


--
-- Name: COLUMN document_locks.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_locks.entity_type IS 'book|manuscript|audio|video';


--
-- Name: COLUMN document_locks.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_locks.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN document_locks.user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_locks.user_id IS 'حائز القفل';


--
-- Name: COLUMN document_locks.lock_token; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_locks.lock_token IS 'رمز القفل';


--
-- Name: COLUMN document_locks.locked_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_locks.locked_at IS 'حيازة القفل';


--
-- Name: COLUMN document_locks.expires_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.document_locks.expires_at IS 'انتهاء صلاحية';


--
-- Name: document_locks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE UNLOGGED SEQUENCE public.document_locks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: document_locks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.document_locks_id_seq OWNED BY public.document_locks.id;


--
-- Name: failed_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.failed_jobs (
    id bigint NOT NULL,
    uuid character varying(255) NOT NULL,
    connection text NOT NULL,
    queue text NOT NULL,
    payload text NOT NULL,
    exception text NOT NULL,
    failed_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: failed_jobs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.failed_jobs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: failed_jobs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.failed_jobs_id_seq OWNED BY public.failed_jobs.id;


--
-- Name: job_batches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.job_batches (
    id character varying(255) NOT NULL,
    name character varying(255) NOT NULL,
    total_jobs integer NOT NULL,
    pending_jobs integer NOT NULL,
    failed_jobs integer NOT NULL,
    failed_job_ids text NOT NULL,
    options text,
    cancelled_at integer,
    created_at integer NOT NULL,
    finished_at integer
);


--
-- Name: jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.jobs (
    id bigint NOT NULL,
    queue character varying(255) NOT NULL,
    payload text NOT NULL,
    attempts smallint NOT NULL,
    reserved_at integer,
    available_at integer NOT NULL,
    created_at integer NOT NULL
);


--
-- Name: jobs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.jobs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: jobs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.jobs_id_seq OWNED BY public.jobs.id;


--
-- Name: knowledge_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.knowledge_links (
    id uuid NOT NULL,
    source_urn character varying(255) NOT NULL,
    target_urn character varying(255) NOT NULL,
    source_type character varying(50) NOT NULL,
    source_id character varying(100) NOT NULL,
    source_anchor_id character varying(100),
    target_type character varying(50) NOT NULL,
    target_id character varying(100) NOT NULL,
    target_anchor_id character varying(100),
    relation_type character varying(50) NOT NULL,
    is_bidirectional boolean DEFAULT false NOT NULL,
    weight numeric(3,2) DEFAULT '1'::numeric NOT NULL,
    confidence numeric(3,2) DEFAULT '1'::numeric NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    verified_by uuid,
    verified_at timestamp(6) with time zone,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_klinks_source_type CHECK (((source_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying, 'content_node'::character varying, 'quran_ayah'::character varying, 'matn_node'::character varying])::text[]))),
    CONSTRAINT chk_klinks_target_type CHECK (((target_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying, 'content_node'::character varying, 'quran_ayah'::character varying, 'matn_node'::character varying])::text[])))
);


--
-- Name: TABLE knowledge_links; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.knowledge_links IS 'الروابط';


--
-- Name: COLUMN knowledge_links.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.id IS 'المعرّف';


--
-- Name: COLUMN knowledge_links.source_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.source_urn IS 'URN المصدر';


--
-- Name: COLUMN knowledge_links.target_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.target_urn IS 'URN الهدف';


--
-- Name: COLUMN knowledge_links.source_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.source_type IS 'نوع المصدر';


--
-- Name: COLUMN knowledge_links.source_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.source_id IS 'معرف المصدر';


--
-- Name: COLUMN knowledge_links.source_anchor_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.source_anchor_id IS 'المعرف الذري';


--
-- Name: COLUMN knowledge_links.target_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.target_type IS 'نوع الهدف';


--
-- Name: COLUMN knowledge_links.target_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.target_id IS 'معرف الهدف';


--
-- Name: COLUMN knowledge_links.target_anchor_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.target_anchor_id IS 'المعرف الذري';


--
-- Name: COLUMN knowledge_links.relation_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.relation_type IS 'نوع الرابط';


--
-- Name: COLUMN knowledge_links.is_bidirectional; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.is_bidirectional IS 'رابط ثنائي';


--
-- Name: COLUMN knowledge_links.weight; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.weight IS 'وزن الرابط';


--
-- Name: COLUMN knowledge_links.confidence; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.confidence IS 'موثوقية الرابط';


--
-- Name: COLUMN knowledge_links.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN knowledge_links.verified_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.verified_at IS 'تاريخ الاعتماد';


--
-- Name: COLUMN knowledge_links.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN knowledge_links.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.knowledge_links.deleted_at IS 'ختم الحذف';


--
-- Name: languages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.languages (
    id uuid NOT NULL,
    code character varying(10) NOT NULL,
    name_arabic character varying(100) NOT NULL,
    name_native character varying(100) NOT NULL,
    direction character varying(3) DEFAULT 'rtl'::character varying NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_languages_direction CHECK (((direction)::text = ANY ((ARRAY['rtl'::character varying, 'ltr'::character varying])::text[])))
);


--
-- Name: TABLE languages; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.languages IS 'اللغات';


--
-- Name: COLUMN languages.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.languages.id IS 'المعرّف';


--
-- Name: COLUMN languages.code; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.languages.code IS 'كود اللغة';


--
-- Name: COLUMN languages.name_arabic; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.languages.name_arabic IS 'الاسم بالعربية';


--
-- Name: COLUMN languages.name_native; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.languages.name_native IS 'الاسم الأصلي';


--
-- Name: COLUMN languages.direction; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.languages.direction IS 'اتجاه الكتابة';


--
-- Name: COLUMN languages.is_active; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.languages.is_active IS 'حالة التفعيل';


--
-- Name: COLUMN languages.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.languages.created_at IS 'تاريخ الإنشاء';


--
-- Name: manuscripts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.manuscripts (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    title character varying(500) NOT NULL,
    original_title character varying(500),
    slug character varying(255) NOT NULL,
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    is_restricted boolean DEFAULT false NOT NULL,
    code character varying(50),
    catalog_number character varying(100),
    parts character varying(255),
    book_id uuid,
    base_manuscript_id uuid,
    is_composite boolean DEFAULT false NOT NULL,
    composite_order integer,
    composite_parent_id uuid,
    is_autograph boolean DEFAULT false NOT NULL,
    completeness_status character varying(50) DEFAULT 'complete'::character varying NOT NULL,
    scribe character varying(255),
    copy_date character varying(255),
    copy_hijri_year integer,
    copy_gregorian_year integer,
    century integer,
    script_type character varying(100),
    material_type character varying(100),
    folios_count integer,
    pages_count integer DEFAULT 0 NOT NULL,
    quires_count integer,
    lines_per_page integer,
    width_cm numeric(5,2),
    height_cm numeric(5,2),
    binding_type character varying(100),
    physical_condition character varying(255),
    has_tashkeel boolean DEFAULT false NOT NULL,
    has_gold_illumination boolean DEFAULT false NOT NULL,
    has_marginalia boolean DEFAULT false NOT NULL,
    incipit text,
    explicit text,
    colophon text,
    inscriptions text,
    repository character varying(255),
    shelf_mark character varying(100),
    collection_name character varying(255),
    country character varying(100),
    city character varying(100),
    iiif_manifest_url character varying(1000),
    cover_path character varying(1000),
    file_path character varying(1000),
    images_count integer DEFAULT 0 NOT NULL,
    codicological_records jsonb DEFAULT '{}'::jsonb NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    language_id uuid,
    description text,
    notes text,
    created_by uuid,
    collated_by uuid,
    is_verified boolean DEFAULT false NOT NULL,
    views_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_manuscripts_completeness CHECK (((completeness_status)::text = ANY ((ARRAY['complete'::character varying, 'fragment'::character varying, 'incomplete_beginning'::character varying, 'incomplete_end'::character varying, 'mutilated'::character varying])::text[]))),
    CONSTRAINT chk_manuscripts_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'typeset'::character varying, 'collated'::character varying, 'edited'::character varying, 'published'::character varying])::text[])))
);


--
-- Name: TABLE manuscripts; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.manuscripts IS 'النسخ الخطية';


--
-- Name: COLUMN manuscripts.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.id IS 'المعرّف';


--
-- Name: COLUMN manuscripts.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN manuscripts.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN manuscripts.title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.title IS 'العنوان';


--
-- Name: COLUMN manuscripts.original_title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.original_title IS 'العنوان الأصلي';


--
-- Name: COLUMN manuscripts.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.slug IS 'المعرف النصي';


--
-- Name: COLUMN manuscripts.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.status IS 'حالة النسخة';


--
-- Name: COLUMN manuscripts.is_restricted; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.is_restricted IS 'الكيان مقيد ويحتاج صلاحية استعراض خاصة';


--
-- Name: COLUMN manuscripts.code; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.code IS 'الرمز التحقيقي';


--
-- Name: COLUMN manuscripts.catalog_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.catalog_number IS 'رقم الفهرس';


--
-- Name: COLUMN manuscripts.parts; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.parts IS 'أجزاء النسخة';


--
-- Name: COLUMN manuscripts.base_manuscript_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.base_manuscript_id IS 'النسخة الأصل';


--
-- Name: COLUMN manuscripts.is_composite; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.is_composite IS 'جزء المجموع';


--
-- Name: COLUMN manuscripts.composite_order; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.composite_order IS 'ترتيب الرسالة';


--
-- Name: COLUMN manuscripts.composite_parent_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.composite_parent_id IS 'المخطوط الأم';


--
-- Name: COLUMN manuscripts.is_autograph; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.is_autograph IS 'نسخة المؤلف';


--
-- Name: COLUMN manuscripts.completeness_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.completeness_status IS 'حالة اكتمال';


--
-- Name: COLUMN manuscripts.scribe; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.scribe IS 'كاش نصي';


--
-- Name: COLUMN manuscripts.copy_date; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.copy_date IS 'تاريخ النسخ';


--
-- Name: COLUMN manuscripts.copy_hijri_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.copy_hijri_year IS 'سنة النسخ';


--
-- Name: COLUMN manuscripts.copy_gregorian_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.copy_gregorian_year IS 'سنة النسخ';


--
-- Name: COLUMN manuscripts.century; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.century IS 'القرن';


--
-- Name: COLUMN manuscripts.script_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.script_type IS 'نوع الخط';


--
-- Name: COLUMN manuscripts.material_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.material_type IS 'مادة الورق';


--
-- Name: COLUMN manuscripts.folios_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.folios_count IS 'عدد الأوراق';


--
-- Name: COLUMN manuscripts.pages_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.pages_count IS 'عدد الصفحات';


--
-- Name: COLUMN manuscripts.quires_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.quires_count IS 'عدد الكراريس';


--
-- Name: COLUMN manuscripts.lines_per_page; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.lines_per_page IS 'عدد الأسطر';


--
-- Name: COLUMN manuscripts.width_cm; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.width_cm IS 'العرض';


--
-- Name: COLUMN manuscripts.height_cm; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.height_cm IS 'الارتفاع';


--
-- Name: COLUMN manuscripts.binding_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.binding_type IS 'نوع التجليد';


--
-- Name: COLUMN manuscripts.physical_condition; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.physical_condition IS 'الحالة الفيزيائية';


--
-- Name: COLUMN manuscripts.has_tashkeel; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.has_tashkeel IS 'النسخة مشكّلة';


--
-- Name: COLUMN manuscripts.has_gold_illumination; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.has_gold_illumination IS 'النسخة مذهّبة';


--
-- Name: COLUMN manuscripts.has_marginalia; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.has_marginalia IS 'حواشي النسخة';


--
-- Name: COLUMN manuscripts.incipit; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.incipit IS 'البداية';


--
-- Name: COLUMN manuscripts.explicit; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.explicit IS 'النهاية';


--
-- Name: COLUMN manuscripts.colophon; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.colophon IS 'خاتمة النساخ';


--
-- Name: COLUMN manuscripts.inscriptions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.inscriptions IS 'القيود';


--
-- Name: COLUMN manuscripts.repository; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.repository IS 'الخزانة';


--
-- Name: COLUMN manuscripts.shelf_mark; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.shelf_mark IS 'علامة الرف';


--
-- Name: COLUMN manuscripts.collection_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.collection_name IS 'اسم المجموعة';


--
-- Name: COLUMN manuscripts.country; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.country IS 'الدولة';


--
-- Name: COLUMN manuscripts.city; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.city IS 'المدينة';


--
-- Name: COLUMN manuscripts.iiif_manifest_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.iiif_manifest_url IS 'رابط البيان';


--
-- Name: COLUMN manuscripts.cover_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.cover_path IS 'مسار الغلاف';


--
-- Name: COLUMN manuscripts.file_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.file_path IS 'مسار الملف';


--
-- Name: COLUMN manuscripts.images_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.images_count IS 'عدد الصور';


--
-- Name: COLUMN manuscripts.codicological_records; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.codicological_records IS 'السجلات الكوديكولوجية';


--
-- Name: COLUMN manuscripts.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN manuscripts.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.description IS 'الوصف';


--
-- Name: COLUMN manuscripts.notes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.notes IS 'الملاحظات';


--
-- Name: COLUMN manuscripts.is_verified; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.is_verified IS 'النسخة معتمدة';


--
-- Name: COLUMN manuscripts.views_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.views_count IS 'عدد المشاهدات';


--
-- Name: COLUMN manuscripts.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN manuscripts.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN manuscripts.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.manuscripts.deleted_at IS 'ختم الحذف';


--
-- Name: manuscripts_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.manuscripts_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: manuscripts_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.manuscripts_serial_number_seq OWNED BY public.manuscripts.serial_number;


--
-- Name: matn_nodes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.matn_nodes (
    id uuid NOT NULL,
    canonical_urn character varying(255),
    matn_entity_type character varying(50) NOT NULL,
    matn_entity_id uuid NOT NULL,
    author_id uuid,
    parent_id uuid,
    type character varying(50) NOT NULL,
    matn_style character varying(20) DEFAULT 'prose'::character varying NOT NULL,
    bayt_number integer,
    meter character varying(100),
    rhyme character varying(50),
    title character varying(500),
    order_index integer DEFAULT 0 NOT NULL,
    content_json jsonb NOT NULL,
    plain_text text NOT NULL,
    commentaries jsonb DEFAULT '[]'::jsonb NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    path public.ltree,
    CONSTRAINT chk_matn_entity_type CHECK (((matn_entity_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying])::text[]))),
    CONSTRAINT chk_matn_node_type CHECK (((type)::text = ANY ((ARRAY['sub-book'::character varying, 'bab'::character varying, 'fasl'::character varying, 'matn_sentence'::character varying, 'matn_bayt'::character varying])::text[]))),
    CONSTRAINT chk_matn_style CHECK (((matn_style)::text = ANY ((ARRAY['prose'::character varying, 'verse'::character varying])::text[])))
);


--
-- Name: TABLE matn_nodes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.matn_nodes IS 'المتون';


--
-- Name: COLUMN matn_nodes.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.id IS 'المعرّف';


--
-- Name: COLUMN matn_nodes.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN matn_nodes.matn_entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.matn_entity_type IS 'نوع الأصل';


--
-- Name: COLUMN matn_nodes.matn_entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.matn_entity_id IS 'معرف الأصل';


--
-- Name: COLUMN matn_nodes.parent_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.parent_id IS 'العقدة الأب';


--
-- Name: COLUMN matn_nodes.type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.type IS 'نوع العقدة';


--
-- Name: COLUMN matn_nodes.matn_style; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.matn_style IS 'نمط المتن';


--
-- Name: COLUMN matn_nodes.bayt_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.bayt_number IS 'الترقيم التسلسلي';


--
-- Name: COLUMN matn_nodes.meter; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.meter IS 'بحر النظم';


--
-- Name: COLUMN matn_nodes.rhyme; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.rhyme IS 'حرف الروي';


--
-- Name: COLUMN matn_nodes.title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.title IS 'العنوان';


--
-- Name: COLUMN matn_nodes.order_index; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.order_index IS 'الترتيب';


--
-- Name: COLUMN matn_nodes.content_json; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.content_json IS 'وثيقة المحرر';


--
-- Name: COLUMN matn_nodes.plain_text; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.plain_text IS 'النص المجرد';


--
-- Name: COLUMN matn_nodes.commentaries; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.commentaries IS 'الشروح';


--
-- Name: COLUMN matn_nodes.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.metadata IS 'البيانات العروضية';


--
-- Name: COLUMN matn_nodes.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN matn_nodes.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN matn_nodes.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.deleted_at IS 'ختم الحذف';


--
-- Name: COLUMN matn_nodes.path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.matn_nodes.path IS 'المسار الهرمي';


--
-- Name: migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.migrations (
    id integer NOT NULL,
    migration character varying(255) NOT NULL,
    batch integer NOT NULL
);


--
-- Name: migrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.migrations_id_seq OWNED BY public.migrations.id;


--
-- Name: node_redirects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.node_redirects (
    id uuid NOT NULL,
    scheme character varying(50) DEFAULT 'slug'::character varying NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    old_identifier character varying(255) NOT NULL,
    node_id uuid NOT NULL,
    http_status smallint DEFAULT '301'::smallint NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_node_redirects_http_status CHECK ((http_status = ANY (ARRAY[301, 302, 308])))
);


--
-- Name: TABLE node_redirects; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.node_redirects IS 'إعادة التوجيه';


--
-- Name: COLUMN node_redirects.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_redirects.id IS 'المعرّف';


--
-- Name: COLUMN node_redirects.scheme; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_redirects.scheme IS 'مخطط المعرف';


--
-- Name: COLUMN node_redirects.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_redirects.entity_type IS 'نوع الأصل';


--
-- Name: COLUMN node_redirects.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_redirects.entity_id IS 'معرف الأصل';


--
-- Name: COLUMN node_redirects.old_identifier; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_redirects.old_identifier IS 'المعرف القديم';


--
-- Name: COLUMN node_redirects.node_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_redirects.node_id IS 'معرف العقدة';


--
-- Name: COLUMN node_redirects.http_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_redirects.http_status IS 'رمز التوجيه';


--
-- Name: COLUMN node_redirects.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_redirects.created_at IS 'تاريخ الإنشاء';


--
-- Name: node_revisions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.node_revisions (
    id uuid NOT NULL,
    node_type character varying(50) DEFAULT 'content_node'::character varying NOT NULL,
    node_id uuid NOT NULL,
    version_number integer NOT NULL,
    content_hash character(64) NOT NULL,
    title character varying(500) NOT NULL,
    content_html text,
    content_json jsonb,
    plain_text text,
    word_count integer DEFAULT 0 NOT NULL,
    char_count integer DEFAULT 0 NOT NULL,
    change_summary text,
    reason character varying(255),
    created_by uuid,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE node_revisions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.node_revisions IS 'المراجعات';


--
-- Name: COLUMN node_revisions.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.id IS 'المعرّف';


--
-- Name: COLUMN node_revisions.node_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.node_type IS 'نوع العقدة';


--
-- Name: COLUMN node_revisions.node_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.node_id IS 'معرف العقدة';


--
-- Name: COLUMN node_revisions.version_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.version_number IS 'رقم الإصدار';


--
-- Name: COLUMN node_revisions.content_hash; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.content_hash IS 'بصمة المحتوى';


--
-- Name: COLUMN node_revisions.title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.title IS 'عنوان النسخة';


--
-- Name: COLUMN node_revisions.content_html; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.content_html IS 'لقطة النص';


--
-- Name: COLUMN node_revisions.content_json; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.content_json IS 'لقطة المحرر';


--
-- Name: COLUMN node_revisions.plain_text; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.plain_text IS 'لقطة النص';


--
-- Name: COLUMN node_revisions.word_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.word_count IS 'عدد الكلمات';


--
-- Name: COLUMN node_revisions.char_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.char_count IS 'عدد الحروف';


--
-- Name: COLUMN node_revisions.change_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.change_summary IS 'ملخص التغييرات';


--
-- Name: COLUMN node_revisions.reason; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.reason IS 'سبب التعديل';


--
-- Name: COLUMN node_revisions.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.node_revisions.created_at IS 'تاريخ المراجعة';


--
-- Name: notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notes (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    node_id uuid,
    anchor_id character varying(100),
    highlight_text text,
    highlight_color character varying(30) DEFAULT 'yellow'::character varying NOT NULL,
    content text NOT NULL,
    is_private boolean DEFAULT true NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_notes_highlight_color CHECK (((highlight_color)::text = ANY ((ARRAY['yellow'::character varying, 'green'::character varying, 'blue'::character varying, 'pink'::character varying, 'orange'::character varying, 'purple'::character varying])::text[])))
);


--
-- Name: TABLE notes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.notes IS 'الحواشي';


--
-- Name: COLUMN notes.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.id IS 'المعرّف';


--
-- Name: COLUMN notes.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.entity_type IS 'نوع الكيان';


--
-- Name: COLUMN notes.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN notes.anchor_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.anchor_id IS 'الموضع الذري';


--
-- Name: COLUMN notes.highlight_text; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.highlight_text IS 'النص المقتبس';


--
-- Name: COLUMN notes.highlight_color; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.highlight_color IS 'لون التظليل';


--
-- Name: COLUMN notes.content; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.content IS 'تعليق الباحث';


--
-- Name: COLUMN notes.is_private; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.is_private IS 'خصوصية الملاحظة';


--
-- Name: COLUMN notes.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN notes.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN notes.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.notes.deleted_at IS 'ختم الحذف';


--
-- Name: password_reset_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.password_reset_tokens (
    email character varying(255) NOT NULL,
    token character varying(255) NOT NULL,
    created_at timestamp(6) with time zone
);


--
-- Name: pending_tree_operations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pending_tree_operations (
    id bigint NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    operation character varying(30) NOT NULL,
    deleted_at timestamp(6) with time zone,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    processed_at timestamp(6) with time zone,
    root_path public.ltree NOT NULL,
    CONSTRAINT chk_pending_operation CHECK (((operation)::text = ANY ((ARRAY['soft_delete'::character varying, 'restore'::character varying, 'hard_delete'::character varying])::text[]))),
    CONSTRAINT chk_pending_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'processing'::character varying, 'completed'::character varying, 'failed'::character varying])::text[])))
);


--
-- Name: TABLE pending_tree_operations; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.pending_tree_operations IS 'الصندوق الصادر';


--
-- Name: COLUMN pending_tree_operations.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.id IS 'المعرّف التسلسلي';


--
-- Name: COLUMN pending_tree_operations.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.entity_type IS 'نوع الأصل';


--
-- Name: COLUMN pending_tree_operations.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.entity_id IS 'معرف الأصل';


--
-- Name: COLUMN pending_tree_operations.operation; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.operation IS 'نوع العملية';


--
-- Name: COLUMN pending_tree_operations.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.deleted_at IS 'ختم الحذف';


--
-- Name: COLUMN pending_tree_operations.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.status IS 'حالة المعالجة';


--
-- Name: COLUMN pending_tree_operations.attempts; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.attempts IS 'عدد المحاولات';


--
-- Name: COLUMN pending_tree_operations.last_error; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.last_error IS 'آخر خطأ';


--
-- Name: COLUMN pending_tree_operations.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.created_at IS 'تاريخ الإدراج';


--
-- Name: COLUMN pending_tree_operations.processed_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.processed_at IS 'اكتمال المعالجة';


--
-- Name: COLUMN pending_tree_operations.root_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.pending_tree_operations.root_path IS 'مسار الجذر';


--
-- Name: pending_tree_operations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pending_tree_operations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: pending_tree_operations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pending_tree_operations_id_seq OWNED BY public.pending_tree_operations.id;


--
-- Name: personal_access_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.personal_access_tokens (
    id bigint NOT NULL,
    tokenable_type character varying(255) NOT NULL,
    tokenable_id bigint NOT NULL,
    name text NOT NULL,
    token character varying(64) NOT NULL,
    abilities text,
    last_used_at timestamp(6) with time zone,
    expires_at timestamp(6) with time zone,
    created_at timestamp(6) with time zone,
    updated_at timestamp(6) with time zone
);


--
-- Name: personal_access_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.personal_access_tokens_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: personal_access_tokens_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.personal_access_tokens_id_seq OWNED BY public.personal_access_tokens.id;


--
-- Name: publishers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.publishers (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    country_code character varying(3),
    city character varying(100),
    website_url character varying(500),
    establishment_year integer,
    is_academic boolean DEFAULT false NOT NULL,
    logo_path character varying(1000),
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone
);


--
-- Name: TABLE publishers; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.publishers IS 'دور النشر';


--
-- Name: COLUMN publishers.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.id IS 'المعرّف';


--
-- Name: COLUMN publishers.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN publishers.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN publishers.name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.name IS 'اسم الدار';


--
-- Name: COLUMN publishers.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.slug IS 'المعرف النصي';


--
-- Name: COLUMN publishers.country_code; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.country_code IS 'كود الدولة';


--
-- Name: COLUMN publishers.city; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.city IS 'المدينة';


--
-- Name: COLUMN publishers.website_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.website_url IS 'الموقع الإلكتروني';


--
-- Name: COLUMN publishers.establishment_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.establishment_year IS 'سنة التأسيس';


--
-- Name: COLUMN publishers.is_academic; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.is_academic IS 'دار نشر';


--
-- Name: COLUMN publishers.logo_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.logo_path IS 'مسار الشعار';


--
-- Name: COLUMN publishers.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN publishers.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN publishers.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN publishers.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.publishers.deleted_at IS 'ختم الحذف';


--
-- Name: publishers_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.publishers_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: publishers_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.publishers_serial_number_seq OWNED BY public.publishers.serial_number;


--
-- Name: quran_ayahs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.quran_ayahs (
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


--
-- Name: TABLE quran_ayahs; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.quran_ayahs IS 'الآيات';


--
-- Name: COLUMN quran_ayahs.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.id IS 'رقم الآية';


--
-- Name: COLUMN quran_ayahs.uuid; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.uuid IS 'معرّف UUID';


--
-- Name: COLUMN quran_ayahs.surah_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.surah_id IS 'السورة';


--
-- Name: COLUMN quran_ayahs.ayah_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.ayah_number IS 'رقم الآية';


--
-- Name: COLUMN quran_ayahs.juz; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.juz IS 'الجزء';


--
-- Name: COLUMN quran_ayahs.hizb; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.hizb IS 'الحزب';


--
-- Name: COLUMN quran_ayahs.rub; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.rub IS 'الربع';


--
-- Name: COLUMN quran_ayahs.page; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.page IS 'صفحة المصحف';


--
-- Name: COLUMN quran_ayahs.manzil; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.manzil IS 'المنازل';


--
-- Name: COLUMN quran_ayahs.sajdah_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.sajdah_type IS 'سجدة التلاوة';


--
-- Name: COLUMN quran_ayahs.text_uthmani; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.text_uthmani IS 'الرسم العثماني';


--
-- Name: COLUMN quran_ayahs.text_imlaei; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.text_imlaei IS 'الرسم الإملائي';


--
-- Name: COLUMN quran_ayahs.content_json; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.content_json IS 'وثيقة المحرر';


--
-- Name: COLUMN quran_ayahs.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.metadata IS 'أسباب النزول';


--
-- Name: COLUMN quran_ayahs.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN quran_ayahs.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_ayahs.canonical_urn IS 'المعرف الكوني';


--
-- Name: quran_surahs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.quran_surahs (
    id smallint NOT NULL,
    name_arabic character varying(100) NOT NULL,
    name_english character varying(100) NOT NULL,
    revelation_type character varying(20) NOT NULL,
    ayahs_count smallint NOT NULL,
    order_index smallint NOT NULL,
    CONSTRAINT chk_quran_surahs_revelation CHECK (((revelation_type)::text = ANY ((ARRAY['meccan'::character varying, 'medinan'::character varying])::text[])))
);


--
-- Name: TABLE quran_surahs; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.quran_surahs IS 'السور';


--
-- Name: COLUMN quran_surahs.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_surahs.id IS 'رقم السورة';


--
-- Name: COLUMN quran_surahs.name_arabic; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_surahs.name_arabic IS 'اسم السورة';


--
-- Name: COLUMN quran_surahs.name_english; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_surahs.name_english IS 'اسم السورة';


--
-- Name: COLUMN quran_surahs.revelation_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_surahs.revelation_type IS 'مكان النزول';


--
-- Name: COLUMN quran_surahs.ayahs_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_surahs.ayahs_count IS 'عدد الآيات';


--
-- Name: COLUMN quran_surahs.order_index; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.quran_surahs.order_index IS 'الترتيب المصحفي';


--
-- Name: reading_positions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reading_positions (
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
    CONSTRAINT chk_reading_positions_progress CHECK (((progress_percentage >= 0.00) AND (progress_percentage <= 100.00)))
);


--
-- Name: TABLE reading_positions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.reading_positions IS 'مواضع القراءة';


--
-- Name: COLUMN reading_positions.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.id IS 'المعرّف';


--
-- Name: COLUMN reading_positions.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.entity_type IS 'نوع الأصل';


--
-- Name: COLUMN reading_positions.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.entity_id IS 'معرف الأصل';


--
-- Name: COLUMN reading_positions.node_slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.node_slug IS 'المعرف النصي';


--
-- Name: COLUMN reading_positions.anchor_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.anchor_id IS 'الموضع الذري';


--
-- Name: COLUMN reading_positions.page_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.page_number IS 'الصفحة المادية';


--
-- Name: COLUMN reading_positions.scroll_offset; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.scroll_offset IS 'إزاحة التمرير';


--
-- Name: COLUMN reading_positions."timestamp"; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions."timestamp" IS 'موضع التشغيل';


--
-- Name: COLUMN reading_positions.progress_percentage; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.progress_percentage IS 'نسبة التقدم';


--
-- Name: COLUMN reading_positions.last_read_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.last_read_at IS 'آخر قراءة';


--
-- Name: COLUMN reading_positions.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN reading_positions.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN reading_positions.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.reading_positions.deleted_at IS 'ختم الحذف';


--
-- Name: seriables; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.seriables (
    series_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    "position" integer DEFAULT 0 NOT NULL
);


--
-- Name: TABLE seriables; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.seriables IS 'جسر ربط';


--
-- Name: COLUMN seriables.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.seriables.entity_type IS 'نوع الكيان';


--
-- Name: COLUMN seriables.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.seriables.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN seriables."position"; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.seriables."position" IS 'ترتيب الجزء';


--
-- Name: series; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.series (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    title character varying(255) NOT NULL,
    slug character varying(255),
    description text,
    author_id uuid,
    items_count integer DEFAULT 0 NOT NULL,
    order_column integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone
);


--
-- Name: TABLE series; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.series IS 'السلاسل';


--
-- Name: COLUMN series.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.id IS 'المعرّف';


--
-- Name: COLUMN series.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN series.title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.title IS 'عنوان السلسلة';


--
-- Name: COLUMN series.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.slug IS 'المعرف النصي';


--
-- Name: COLUMN series.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.description IS 'الوصف';


--
-- Name: COLUMN series.author_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.author_id IS 'عالم السلسلة';


--
-- Name: COLUMN series.items_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.items_count IS 'عدد الأجزاء';


--
-- Name: COLUMN series.order_column; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.order_column IS 'ترتيب السلسلة';


--
-- Name: COLUMN series.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN series.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN series.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.series.deleted_at IS 'ختم الحذف';


--
-- Name: series_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.series_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: series_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.series_serial_number_seq OWNED BY public.series.serial_number;


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    id character varying(255) NOT NULL,
    user_id uuid,
    ip_address character varying(45),
    user_agent text,
    payload text NOT NULL,
    last_activity integer NOT NULL
);


--
-- Name: shelves; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shelves (
    id uuid NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    library_name character varying(255),
    hall_name character varying(100),
    cabinet_number character varying(50),
    shelf_number character varying(50),
    description text,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE shelves; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.shelves IS 'الخزائن';


--
-- Name: COLUMN shelves.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.id IS 'المعرّف';


--
-- Name: COLUMN shelves.name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.name IS 'اسم الخزانة';


--
-- Name: COLUMN shelves.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.slug IS 'المعرف النصي';


--
-- Name: COLUMN shelves.library_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.library_name IS 'دار الكتب';


--
-- Name: COLUMN shelves.hall_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.hall_name IS 'القاعة';


--
-- Name: COLUMN shelves.cabinet_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.cabinet_number IS 'رقم الدولاب';


--
-- Name: COLUMN shelves.shelf_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.shelf_number IS 'رقم الرف';


--
-- Name: COLUMN shelves.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.description IS 'الوصف';


--
-- Name: COLUMN shelves.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN shelves.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.shelves.updated_at IS 'تاريخ التحديث';


--
-- Name: studio_locks; Type: TABLE; Schema: public; Owner: -
--

CREATE UNLOGGED TABLE public.studio_locks (
    node_id uuid NOT NULL,
    user_id uuid NOT NULL,
    lock_token character varying(100) NOT NULL,
    locked_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at timestamp(6) with time zone NOT NULL
);


--
-- Name: TABLE studio_locks; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.studio_locks IS 'أقفال التحرير';


--
-- Name: COLUMN studio_locks.node_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.studio_locks.node_id IS 'معرف العقدة';


--
-- Name: COLUMN studio_locks.user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.studio_locks.user_id IS 'حائز القفل';


--
-- Name: COLUMN studio_locks.lock_token; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.studio_locks.lock_token IS 'رمز القفل';


--
-- Name: COLUMN studio_locks.locked_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.studio_locks.locked_at IS 'حيازة القفل';


--
-- Name: COLUMN studio_locks.expires_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.studio_locks.expires_at IS 'انتهاء صلاحية';


--
-- Name: taggables; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.taggables (
    tag_id uuid NOT NULL,
    entity_type character varying(50) NOT NULL,
    entity_id uuid NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE taggables; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.taggables IS 'جسر ربط';


--
-- Name: COLUMN taggables.entity_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.taggables.entity_type IS 'نوع الكيان';


--
-- Name: COLUMN taggables.entity_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.taggables.entity_id IS 'معرف الكيان';


--
-- Name: COLUMN taggables.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.taggables.created_at IS 'تاريخ الإنشاء';


--
-- Name: tags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tags (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    type character varying(100) DEFAULT 'general'::character varying NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE tags; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.tags IS 'الوسوم الحرة';


--
-- Name: COLUMN tags.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.tags.id IS 'المعرّف';


--
-- Name: COLUMN tags.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.tags.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN tags.name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.tags.name IS 'الاسم';


--
-- Name: COLUMN tags.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.tags.slug IS 'المعرف النصي';


--
-- Name: COLUMN tags.type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.tags.type IS 'نمط الوسم';


--
-- Name: COLUMN tags.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.tags.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN tags.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.tags.updated_at IS 'تاريخ التحديث';


--
-- Name: tags_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tags_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tags_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tags_serial_number_seq OWNED BY public.tags.serial_number;


--
-- Name: topics; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.topics (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    description text,
    parent_id uuid,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    path public.ltree
);


--
-- Name: TABLE topics; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.topics IS 'الموضوعات والفنون';


--
-- Name: COLUMN topics.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.id IS 'المعرّف';


--
-- Name: COLUMN topics.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN topics.name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.name IS 'الاسم';


--
-- Name: COLUMN topics.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.slug IS 'المعرف النصي';


--
-- Name: COLUMN topics.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.description IS 'الوصف';


--
-- Name: COLUMN topics.parent_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.parent_id IS 'الموضوع الأب';


--
-- Name: COLUMN topics.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN topics.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN topics.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.deleted_at IS 'ختم الحذف';


--
-- Name: COLUMN topics.path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.topics.path IS 'المسار الهرمي';


--
-- Name: topics_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.topics_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: topics_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.topics_serial_number_seq OWNED BY public.topics.serial_number;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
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
    updated_at timestamp(6) with time zone
);


--
-- Name: TABLE users; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.users IS 'المستخدمون';


--
-- Name: COLUMN users.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.id IS 'المعرّف';


--
-- Name: COLUMN users.name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.name IS 'الاسم';


--
-- Name: COLUMN users.email; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.email IS 'البريد';


--
-- Name: COLUMN users.role; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.role IS 'الدور';


--
-- Name: COLUMN users.is_active; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.is_active IS 'نشط';


--
-- Name: COLUMN users.email_verified_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.email_verified_at IS 'التحقق';


--
-- Name: COLUMN users.password; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.password IS 'المرور';


--
-- Name: COLUMN users.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.metadata IS 'البيانات';


--
-- Name: COLUMN users.last_studio_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.last_studio_type IS 'الاستوديو';


--
-- Name: COLUMN users.last_studio_slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.last_studio_slug IS 'الأصل';


--
-- Name: COLUMN users.last_studio_child_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.users.last_studio_child_id IS 'العقدة';


--
-- Name: versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.versions (
    id uuid NOT NULL,
    canonical_urn character varying(255),
    versionable_type character varying(50) NOT NULL,
    versionable_id uuid NOT NULL,
    title character varying(500),
    edition_number integer DEFAULT 1 NOT NULL,
    edition_hijri_year integer,
    edition_gregorian_year integer,
    is_default boolean DEFAULT false NOT NULL,
    publisher_id uuid,
    language_id uuid,
    shelf_id uuid,
    investigator_name character varying(255),
    file_path character varying(1000),
    cover_path character varying(1000),
    format character varying(20) DEFAULT 'pdf'::character varying NOT NULL,
    file_size_bytes bigint DEFAULT '0'::bigint NOT NULL,
    checksum_sha256 character(64),
    isbn character varying(20),
    pages_count integer,
    volumes_count integer DEFAULT 1 NOT NULL,
    ocr_status character varying(30) DEFAULT 'none'::character varying NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_versions_ocr CHECK (((ocr_status)::text = ANY ((ARRAY['none'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'verified'::character varying])::text[]))),
    CONSTRAINT chk_versions_type CHECK (((versionable_type)::text = ANY ((ARRAY['book'::character varying, 'manuscript'::character varying, 'audio'::character varying, 'video'::character varying])::text[])))
);


--
-- Name: TABLE versions; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.versions IS 'الطبعات';


--
-- Name: COLUMN versions.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.id IS 'المعرّف';


--
-- Name: COLUMN versions.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN versions.versionable_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.versionable_type IS 'نوع الأصل';


--
-- Name: COLUMN versions.versionable_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.versionable_id IS 'معرف الأصل';


--
-- Name: COLUMN versions.title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.title IS 'عنوان الطبعة';


--
-- Name: COLUMN versions.edition_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.edition_number IS 'رقم الطبعة';


--
-- Name: COLUMN versions.edition_hijri_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.edition_hijri_year IS 'سنة الطبعة';


--
-- Name: COLUMN versions.edition_gregorian_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.edition_gregorian_year IS 'سنة الطبعة';


--
-- Name: COLUMN versions.is_default; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.is_default IS 'الطبعة المعتمدة';


--
-- Name: COLUMN versions.investigator_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.investigator_name IS 'كاش سريع';


--
-- Name: COLUMN versions.file_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.file_path IS 'مسار الملف';


--
-- Name: COLUMN versions.cover_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.cover_path IS 'مسار الغلاف';


--
-- Name: COLUMN versions.format; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.format IS 'صيغة الملف';


--
-- Name: COLUMN versions.file_size_bytes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.file_size_bytes IS 'حجم الملف';


--
-- Name: COLUMN versions.checksum_sha256; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.checksum_sha256 IS 'بصمة المحتوى';


--
-- Name: COLUMN versions.isbn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.isbn IS 'الرقم الدولي';


--
-- Name: COLUMN versions.pages_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.pages_count IS 'عدد الصفحات';


--
-- Name: COLUMN versions.volumes_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.volumes_count IS 'عدد المجلدات';


--
-- Name: COLUMN versions.ocr_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.ocr_status IS 'حالة التعرف';


--
-- Name: COLUMN versions.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN versions.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN versions.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN versions.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.versions.deleted_at IS 'ختم الحذف';


--
-- Name: videos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.videos (
    id uuid NOT NULL,
    serial_number bigint NOT NULL,
    canonical_urn character varying(255),
    title character varying(500) NOT NULL,
    subtitle character varying(500),
    slug character varying(255) NOT NULL,
    code character varying(50),
    status character varying(30) DEFAULT 'draft'::character varying NOT NULL,
    is_restricted boolean DEFAULT false NOT NULL,
    content_type character varying(50) DEFAULT 'lecture'::character varying NOT NULL,
    speaker character varying(255),
    series_id uuid,
    season_number integer,
    episode_number integer,
    event_name character varying(255),
    recording_date date,
    recording_hijri_year integer,
    recording_location character varying(255),
    recording_city character varying(100),
    recording_country character varying(100),
    duration_ms bigint DEFAULT '0'::bigint NOT NULL,
    resolution character varying(20),
    width_pixels integer,
    height_pixels integer,
    frame_rate numeric(5,2),
    format character varying(20) DEFAULT 'mp4'::character varying NOT NULL,
    video_codec character varying(50),
    audio_codec character varying(50),
    bitrate integer,
    file_size_bytes bigint DEFAULT '0'::bigint NOT NULL,
    file_checksum character(64),
    stream_url character varying(1000),
    external_id character varying(255),
    file_path character varying(1000),
    cover_path character varying(1000),
    thumbnail_path character varying(1000),
    scenes_count integer DEFAULT 0 NOT NULL,
    slides_count integer DEFAULT 0 NOT NULL,
    segments_count integer DEFAULT 0 NOT NULL,
    transcription_status character varying(30) DEFAULT 'not_started'::character varying NOT NULL,
    transcriber_id uuid,
    transcription_completed_at timestamp(6) with time zone,
    audio_id uuid,
    book_id uuid,
    language_id uuid,
    abstract text,
    description text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    license_type character varying(50) DEFAULT 'public_domain'::character varying NOT NULL,
    copyright_status character varying(50) DEFAULT 'unknown'::character varying NOT NULL,
    created_by uuid,
    is_featured boolean DEFAULT false NOT NULL,
    views_count integer DEFAULT 0 NOT NULL,
    plays_count integer DEFAULT 0 NOT NULL,
    downloads_count integer DEFAULT 0 NOT NULL,
    created_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(6) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at timestamp(6) with time zone,
    CONSTRAINT chk_videos_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'transcribed'::character varying, 'verified'::character varying, 'revised'::character varying, 'curriculum'::character varying, 'published'::character varying])::text[]))),
    CONSTRAINT chk_videos_transcription CHECK (((transcription_status)::text = ANY ((ARRAY['not_started'::character varying, 'in_progress'::character varying, 'reviewed'::character varying, 'final'::character varying])::text[])))
);


--
-- Name: TABLE videos; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.videos IS 'المرئيات';


--
-- Name: COLUMN videos.id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.id IS 'المعرّف';


--
-- Name: COLUMN videos.serial_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.serial_number IS 'الرقم التسلسلي';


--
-- Name: COLUMN videos.canonical_urn; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.canonical_urn IS 'المعرف الكوني';


--
-- Name: COLUMN videos.title; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.title IS 'اسم الملف';


--
-- Name: COLUMN videos.subtitle; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.subtitle IS 'العنوان الفرعي';


--
-- Name: COLUMN videos.slug; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.slug IS 'المعرف النصي';


--
-- Name: COLUMN videos.code; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.code IS 'الرمز التحقيقي';


--
-- Name: COLUMN videos.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.status IS 'حالة التسجيل';


--
-- Name: COLUMN videos.is_restricted; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.is_restricted IS 'الكيان مقيد ويحتاج صلاحية استعراض خاصة';


--
-- Name: COLUMN videos.content_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.content_type IS 'نوع المحتوى';


--
-- Name: COLUMN videos.speaker; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.speaker IS 'المتحدث';


--
-- Name: COLUMN videos.season_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.season_number IS 'رقم الموسم';


--
-- Name: COLUMN videos.episode_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.episode_number IS 'رقم الحلقة';


--
-- Name: COLUMN videos.event_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.event_name IS 'اسم الفعالية';


--
-- Name: COLUMN videos.recording_date; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.recording_date IS 'تاريخ التسجيل';


--
-- Name: COLUMN videos.recording_hijri_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.recording_hijri_year IS 'سنة التسجيل';


--
-- Name: COLUMN videos.recording_location; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.recording_location IS 'مكان التسجيل';


--
-- Name: COLUMN videos.recording_city; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.recording_city IS 'مدينة التسجيل';


--
-- Name: COLUMN videos.recording_country; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.recording_country IS 'دولة التسجيل';


--
-- Name: COLUMN videos.duration_ms; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.duration_ms IS 'المدة';


--
-- Name: COLUMN videos.resolution; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.resolution IS 'دقة العرض';


--
-- Name: COLUMN videos.width_pixels; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.width_pixels IS 'العرض';


--
-- Name: COLUMN videos.height_pixels; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.height_pixels IS 'الارتفاع';


--
-- Name: COLUMN videos.frame_rate; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.frame_rate IS 'معدل الإطارات';


--
-- Name: COLUMN videos.format; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.format IS 'صيغة الملف';


--
-- Name: COLUMN videos.video_codec; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.video_codec IS 'ترميز الفيديو';


--
-- Name: COLUMN videos.audio_codec; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.audio_codec IS 'ترميز الصوت';


--
-- Name: COLUMN videos.bitrate; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.bitrate IS 'معدل البت';


--
-- Name: COLUMN videos.file_size_bytes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.file_size_bytes IS 'حجم الملف';


--
-- Name: COLUMN videos.file_checksum; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.file_checksum IS 'بصمة الملف';


--
-- Name: COLUMN videos.stream_url; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.stream_url IS 'رابط البث';


--
-- Name: COLUMN videos.external_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.external_id IS 'معرّف المنصة';


--
-- Name: COLUMN videos.file_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.file_path IS 'مسار الملف';


--
-- Name: COLUMN videos.cover_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.cover_path IS 'مسار الغلاف';


--
-- Name: COLUMN videos.thumbnail_path; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.thumbnail_path IS 'مسار الصورة';


--
-- Name: COLUMN videos.scenes_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.scenes_count IS 'عدد المشاهد';


--
-- Name: COLUMN videos.slides_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.slides_count IS 'عدد الشرائح';


--
-- Name: COLUMN videos.segments_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.segments_count IS 'عدد المقاطع';


--
-- Name: COLUMN videos.transcription_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.transcription_status IS 'حالة التفريغ';


--
-- Name: COLUMN videos.transcription_completed_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.transcription_completed_at IS 'اكتمال التفريغ';


--
-- Name: COLUMN videos.abstract; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.abstract IS 'المستخلص';


--
-- Name: COLUMN videos.description; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.description IS 'الوصف';


--
-- Name: COLUMN videos.metadata; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.metadata IS 'البيانات الوصفية';


--
-- Name: COLUMN videos.license_type; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.license_type IS 'نوع الترخيص';


--
-- Name: COLUMN videos.copyright_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.copyright_status IS 'حالة حقوق';


--
-- Name: COLUMN videos.is_featured; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.is_featured IS 'التسجيل مميز';


--
-- Name: COLUMN videos.views_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.views_count IS 'عدد المشاهدات';


--
-- Name: COLUMN videos.plays_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.plays_count IS 'عدد المشاهدات';


--
-- Name: COLUMN videos.downloads_count; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.downloads_count IS 'عدد التنزيلات';


--
-- Name: COLUMN videos.created_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.created_at IS 'تاريخ الإنشاء';


--
-- Name: COLUMN videos.updated_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.updated_at IS 'تاريخ التحديث';


--
-- Name: COLUMN videos.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.videos.deleted_at IS 'ختم الحذف';


--
-- Name: videos_serial_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.videos_serial_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: videos_serial_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.videos_serial_number_seq OWNED BY public.videos.serial_number;


--
-- Name: audios serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios ALTER COLUMN serial_number SET DEFAULT nextval('public.audios_serial_number_seq'::regclass);


--
-- Name: authors serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.authors ALTER COLUMN serial_number SET DEFAULT nextval('public.authors_serial_number_seq'::regclass);


--
-- Name: bookers serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookers ALTER COLUMN serial_number SET DEFAULT nextval('public.bookers_serial_number_seq'::regclass);


--
-- Name: books serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books ALTER COLUMN serial_number SET DEFAULT nextval('public.books_serial_number_seq'::regclass);


--
-- Name: categories serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories ALTER COLUMN serial_number SET DEFAULT nextval('public.categories_serial_number_seq'::regclass);


--
-- Name: collections serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.collections ALTER COLUMN serial_number SET DEFAULT nextval('public.collections_serial_number_seq'::regclass);


--
-- Name: document_locks id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_locks ALTER COLUMN id SET DEFAULT nextval('public.document_locks_id_seq'::regclass);


--
-- Name: failed_jobs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.failed_jobs ALTER COLUMN id SET DEFAULT nextval('public.failed_jobs_id_seq'::regclass);


--
-- Name: jobs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs ALTER COLUMN id SET DEFAULT nextval('public.jobs_id_seq'::regclass);


--
-- Name: manuscripts serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts ALTER COLUMN serial_number SET DEFAULT nextval('public.manuscripts_serial_number_seq'::regclass);


--
-- Name: migrations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.migrations ALTER COLUMN id SET DEFAULT nextval('public.migrations_id_seq'::regclass);


--
-- Name: pending_tree_operations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pending_tree_operations ALTER COLUMN id SET DEFAULT nextval('public.pending_tree_operations_id_seq'::regclass);


--
-- Name: personal_access_tokens id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personal_access_tokens ALTER COLUMN id SET DEFAULT nextval('public.personal_access_tokens_id_seq'::regclass);


--
-- Name: publishers serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.publishers ALTER COLUMN serial_number SET DEFAULT nextval('public.publishers_serial_number_seq'::regclass);


--
-- Name: series serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.series ALTER COLUMN serial_number SET DEFAULT nextval('public.series_serial_number_seq'::regclass);


--
-- Name: tags serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags ALTER COLUMN serial_number SET DEFAULT nextval('public.tags_serial_number_seq'::regclass);


--
-- Name: topics serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.topics ALTER COLUMN serial_number SET DEFAULT nextval('public.topics_serial_number_seq'::regclass);


--
-- Name: videos serial_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos ALTER COLUMN serial_number SET DEFAULT nextval('public.videos_serial_number_seq'::regclass);


--
-- Name: activities activities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_pkey PRIMARY KEY (id);


--
-- Name: agent_conversation_messages agent_conversation_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_conversation_messages
    ADD CONSTRAINT agent_conversation_messages_pkey PRIMARY KEY (id);


--
-- Name: agent_conversations agent_conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.agent_conversations
    ADD CONSTRAINT agent_conversations_pkey PRIMARY KEY (id);


--
-- Name: ai_usage_logs ai_usage_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_usage_logs
    ADD CONSTRAINT ai_usage_logs_pkey PRIMARY KEY (id);


--
-- Name: audios audios_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: audios audios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_pkey PRIMARY KEY (id);


--
-- Name: audios audios_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_serial_number_unique UNIQUE (serial_number);


--
-- Name: audios audios_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_slug_unique UNIQUE (slug);


--
-- Name: authorables authorables_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.authorables
    ADD CONSTRAINT authorables_pkey PRIMARY KEY (author_id, authorable_type, authorable_id);


--
-- Name: authors authors_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.authors
    ADD CONSTRAINT authors_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: authors authors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.authors
    ADD CONSTRAINT authors_pkey PRIMARY KEY (id);


--
-- Name: authors authors_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.authors
    ADD CONSTRAINT authors_serial_number_unique UNIQUE (serial_number);


--
-- Name: authors authors_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.authors
    ADD CONSTRAINT authors_slug_unique UNIQUE (slug);


--
-- Name: block_lineage block_lineage_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.block_lineage
    ADD CONSTRAINT block_lineage_pkey PRIMARY KEY (id);


--
-- Name: book_topic book_topic_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.book_topic
    ADD CONSTRAINT book_topic_pkey PRIMARY KEY (book_id, topic_id);


--
-- Name: bookables bookables_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookables
    ADD CONSTRAINT bookables_pkey PRIMARY KEY (booker_id, bookable_type, bookable_id, role);


--
-- Name: bookers bookers_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookers
    ADD CONSTRAINT bookers_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: bookers bookers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookers
    ADD CONSTRAINT bookers_pkey PRIMARY KEY (id);


--
-- Name: bookers bookers_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookers
    ADD CONSTRAINT bookers_serial_number_unique UNIQUE (serial_number);


--
-- Name: bookers bookers_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookers
    ADD CONSTRAINT bookers_slug_unique UNIQUE (slug);


--
-- Name: books books_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: books books_isbn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_isbn_unique UNIQUE (isbn);


--
-- Name: books books_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_pkey PRIMARY KEY (id);


--
-- Name: books books_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_serial_number_unique UNIQUE (serial_number);


--
-- Name: books books_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_slug_unique UNIQUE (slug);


--
-- Name: cache_locks cache_locks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cache_locks
    ADD CONSTRAINT cache_locks_pkey PRIMARY KEY (key);


--
-- Name: cache cache_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cache
    ADD CONSTRAINT cache_pkey PRIMARY KEY (key);


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);


--
-- Name: categories categories_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_serial_number_unique UNIQUE (serial_number);


--
-- Name: categories categories_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_slug_unique UNIQUE (slug);


--
-- Name: categorizables categorizables_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categorizables
    ADD CONSTRAINT categorizables_pkey PRIMARY KEY (category_id, entity_type, entity_id);


--
-- Name: collectables collectables_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.collectables
    ADD CONSTRAINT collectables_pkey PRIMARY KEY (collection_id, entity_type, entity_id);


--
-- Name: collections collections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.collections
    ADD CONSTRAINT collections_pkey PRIMARY KEY (id);


--
-- Name: collections collections_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.collections
    ADD CONSTRAINT collections_serial_number_unique UNIQUE (serial_number);


--
-- Name: comments comments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.comments
    ADD CONSTRAINT comments_pkey PRIMARY KEY (id);


--
-- Name: content_chunks content_chunks_node_chunk_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_chunks
    ADD CONSTRAINT content_chunks_node_chunk_unique UNIQUE (content_node_id, chunk_index);


--
-- Name: content_chunks content_chunks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_chunks
    ADD CONSTRAINT content_chunks_pkey PRIMARY KEY (id);


--
-- Name: content_nodes content_nodes_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_nodes
    ADD CONSTRAINT content_nodes_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: content_nodes content_nodes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_nodes
    ADD CONSTRAINT content_nodes_pkey PRIMARY KEY (id);


--
-- Name: deletions deletions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deletions
    ADD CONSTRAINT deletions_pkey PRIMARY KEY (id);


--
-- Name: document_locks document_locks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_locks
    ADD CONSTRAINT document_locks_pkey PRIMARY KEY (id);


--
-- Name: failed_jobs failed_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.failed_jobs
    ADD CONSTRAINT failed_jobs_pkey PRIMARY KEY (id);


--
-- Name: failed_jobs failed_jobs_uuid_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.failed_jobs
    ADD CONSTRAINT failed_jobs_uuid_unique UNIQUE (uuid);


--
-- Name: job_batches job_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_batches
    ADD CONSTRAINT job_batches_pkey PRIMARY KEY (id);


--
-- Name: jobs jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_pkey PRIMARY KEY (id);


--
-- Name: knowledge_links knowledge_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.knowledge_links
    ADD CONSTRAINT knowledge_links_pkey PRIMARY KEY (id);


--
-- Name: languages languages_code_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.languages
    ADD CONSTRAINT languages_code_unique UNIQUE (code);


--
-- Name: languages languages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.languages
    ADD CONSTRAINT languages_pkey PRIMARY KEY (id);


--
-- Name: manuscripts manuscripts_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: manuscripts manuscripts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_pkey PRIMARY KEY (id);


--
-- Name: manuscripts manuscripts_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_serial_number_unique UNIQUE (serial_number);


--
-- Name: manuscripts manuscripts_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_slug_unique UNIQUE (slug);


--
-- Name: matn_nodes matn_nodes_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: matn_nodes matn_nodes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_pkey PRIMARY KEY (id);


--
-- Name: migrations migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.migrations
    ADD CONSTRAINT migrations_pkey PRIMARY KEY (id);


--
-- Name: node_redirects node_redirects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.node_redirects
    ADD CONSTRAINT node_redirects_pkey PRIMARY KEY (id);


--
-- Name: node_revisions node_revisions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.node_revisions
    ADD CONSTRAINT node_revisions_pkey PRIMARY KEY (id);


--
-- Name: notes notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_pkey PRIMARY KEY (id);


--
-- Name: password_reset_tokens password_reset_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (email);


--
-- Name: pending_tree_operations pending_tree_operations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pending_tree_operations
    ADD CONSTRAINT pending_tree_operations_pkey PRIMARY KEY (id);


--
-- Name: personal_access_tokens personal_access_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personal_access_tokens
    ADD CONSTRAINT personal_access_tokens_pkey PRIMARY KEY (id);


--
-- Name: personal_access_tokens personal_access_tokens_token_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personal_access_tokens
    ADD CONSTRAINT personal_access_tokens_token_unique UNIQUE (token);


--
-- Name: publishers publishers_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.publishers
    ADD CONSTRAINT publishers_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: publishers publishers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.publishers
    ADD CONSTRAINT publishers_pkey PRIMARY KEY (id);


--
-- Name: publishers publishers_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.publishers
    ADD CONSTRAINT publishers_serial_number_unique UNIQUE (serial_number);


--
-- Name: publishers publishers_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.publishers
    ADD CONSTRAINT publishers_slug_unique UNIQUE (slug);


--
-- Name: quran_ayahs quran_ayahs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quran_ayahs
    ADD CONSTRAINT quran_ayahs_pkey PRIMARY KEY (id);


--
-- Name: quran_ayahs quran_ayahs_uuid_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quran_ayahs
    ADD CONSTRAINT quran_ayahs_uuid_unique UNIQUE (uuid);


--
-- Name: quran_surahs quran_surahs_order_index_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quran_surahs
    ADD CONSTRAINT quran_surahs_order_index_unique UNIQUE (order_index);


--
-- Name: quran_surahs quran_surahs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quran_surahs
    ADD CONSTRAINT quran_surahs_pkey PRIMARY KEY (id);


--
-- Name: reading_positions reading_positions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reading_positions
    ADD CONSTRAINT reading_positions_pkey PRIMARY KEY (id);


--
-- Name: seriables seriables_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seriables
    ADD CONSTRAINT seriables_pkey PRIMARY KEY (series_id, entity_type, entity_id);


--
-- Name: series series_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_pkey PRIMARY KEY (id);


--
-- Name: series series_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_serial_number_unique UNIQUE (serial_number);


--
-- Name: series series_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_slug_unique UNIQUE (slug);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (id);


--
-- Name: shelves shelves_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shelves
    ADD CONSTRAINT shelves_pkey PRIMARY KEY (id);


--
-- Name: shelves shelves_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shelves
    ADD CONSTRAINT shelves_slug_unique UNIQUE (slug);


--
-- Name: studio_locks studio_locks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.studio_locks
    ADD CONSTRAINT studio_locks_pkey PRIMARY KEY (node_id);


--
-- Name: taggables taggables_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.taggables
    ADD CONSTRAINT taggables_pkey PRIMARY KEY (tag_id, entity_type, entity_id);


--
-- Name: tags tags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_pkey PRIMARY KEY (id);


--
-- Name: tags tags_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_serial_number_unique UNIQUE (serial_number);


--
-- Name: tags tags_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_slug_unique UNIQUE (slug);


--
-- Name: topics topics_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_pkey PRIMARY KEY (id);


--
-- Name: topics topics_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_serial_number_unique UNIQUE (serial_number);


--
-- Name: topics topics_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_slug_unique UNIQUE (slug);


--
-- Name: document_locks uniq_document_locks_entity; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_locks
    ADD CONSTRAINT uniq_document_locks_entity UNIQUE (entity_type, entity_id);


--
-- Name: block_lineage uq_block_lineage_forward; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.block_lineage
    ADD CONSTRAINT uq_block_lineage_forward UNIQUE (entity_type, entity_id, old_anchor_id, new_anchor_id, action);


--
-- Name: node_redirects uq_node_redirects_identifier; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.node_redirects
    ADD CONSTRAINT uq_node_redirects_identifier UNIQUE (scheme, entity_type, entity_id, old_identifier);


--
-- Name: node_revisions uq_node_version; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.node_revisions
    ADD CONSTRAINT uq_node_version UNIQUE (node_id, version_number);


--
-- Name: quran_ayahs uq_surah_ayah; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quran_ayahs
    ADD CONSTRAINT uq_surah_ayah UNIQUE (surah_id, ayah_number);


--
-- Name: reading_positions uq_user_entity_reading_pos; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reading_positions
    ADD CONSTRAINT uq_user_entity_reading_pos UNIQUE (user_id, entity_type, entity_id);


--
-- Name: users users_email_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_unique UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: versions versions_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: versions versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_pkey PRIMARY KEY (id);


--
-- Name: videos videos_canonical_urn_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_canonical_urn_unique UNIQUE (canonical_urn);


--
-- Name: videos videos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_pkey PRIMARY KEY (id);


--
-- Name: videos videos_serial_number_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_serial_number_unique UNIQUE (serial_number);


--
-- Name: videos videos_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_slug_unique UNIQUE (slug);


--
-- Name: agent_conversation_messages_conversation_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX agent_conversation_messages_conversation_id_index ON public.agent_conversation_messages USING btree (conversation_id);


--
-- Name: agent_conversations_entity_type_entity_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX agent_conversations_entity_type_entity_id_index ON public.agent_conversations USING btree (entity_type, entity_id);


--
-- Name: agent_conversations_node_slug_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX agent_conversations_node_slug_index ON public.agent_conversations USING btree (node_slug);


--
-- Name: agent_conversations_participant_entity_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX agent_conversations_participant_entity_idx ON public.agent_conversations USING btree (participant_type, participant_id, entity_type, entity_id, updated_at);


--
-- Name: ai_usage_logs_conversation_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ai_usage_logs_conversation_id_index ON public.ai_usage_logs USING btree (conversation_id);


--
-- Name: ai_usage_logs_invocation_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ai_usage_logs_invocation_id_index ON public.ai_usage_logs USING btree (invocation_id);


--
-- Name: ai_usage_logs_model_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ai_usage_logs_model_index ON public.ai_usage_logs USING btree (model);


--
-- Name: ai_usage_logs_operation_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ai_usage_logs_operation_index ON public.ai_usage_logs USING btree (operation);


--
-- Name: ai_usage_logs_provider_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ai_usage_logs_provider_index ON public.ai_usage_logs USING btree (provider);


--
-- Name: ai_usage_user_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ai_usage_user_date_idx ON public.ai_usage_logs USING btree (user_id, created_at);


--
-- Name: content_chunks_content_hash_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX content_chunks_content_hash_index ON public.content_chunks USING btree (content_hash);


--
-- Name: content_chunks_embedding_hnsw_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX content_chunks_embedding_hnsw_idx ON public.content_chunks USING hnsw (embedding public.vector_cosine_ops);


--
-- Name: content_chunks_entity_type_entity_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX content_chunks_entity_type_entity_id_index ON public.content_chunks USING btree (entity_type, entity_id);


--
-- Name: content_chunks_search_vector_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX content_chunks_search_vector_gin ON public.content_chunks USING gin (search_vector);


--
-- Name: conversation_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversation_index ON public.agent_conversation_messages USING btree (conversation_id, participant_type, participant_id, updated_at);


--
-- Name: idx_activities_batch; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activities_batch ON public.activities USING btree (batch_uuid) WHERE (batch_uuid IS NOT NULL);


--
-- Name: idx_activities_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activities_entity ON public.activities USING btree (entity_type, entity_id);


--
-- Name: idx_activities_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activities_type ON public.activities USING btree (activity_type);


--
-- Name: idx_activities_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activities_user ON public.activities USING btree (user_id, created_at);


--
-- Name: idx_audios_book_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audios_book_status ON public.audios USING btree (book_id, status);


--
-- Name: idx_audios_canonical_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audios_canonical_urn ON public.audios USING btree (canonical_urn);


--
-- Name: idx_audios_content_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audios_content_status ON public.audios USING btree (content_type, status);


--
-- Name: idx_audios_external_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audios_external_id ON public.audios USING btree (external_id);


--
-- Name: idx_audios_is_restricted; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audios_is_restricted ON public.audios USING btree (status, id) WHERE (is_restricted = true);


--
-- Name: idx_audios_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audios_metadata_gin ON public.audios USING gin (metadata);


--
-- Name: idx_audios_series_episode; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audios_series_episode ON public.audios USING btree (series_id, episode_number);


--
-- Name: idx_audios_year_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audios_year_status ON public.audios USING btree (recording_hijri_year, status);


--
-- Name: idx_authorables_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_authorables_entity ON public.authorables USING btree (authorable_type, authorable_id);


--
-- Name: idx_authors_canonical_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_authors_canonical_urn ON public.authors USING btree (canonical_urn);


--
-- Name: idx_authors_century; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_authors_century ON public.authors USING btree (century_hijri);


--
-- Name: idx_authors_death_hijri; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_authors_death_hijri ON public.authors USING btree (death_hijri_year);


--
-- Name: idx_authors_famous_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_authors_famous_name ON public.authors USING btree (famous_name);


--
-- Name: idx_authors_madhab; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_authors_madhab ON public.authors USING btree (madhab);


--
-- Name: idx_authors_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_authors_metadata_gin ON public.authors USING gin (metadata);


--
-- Name: idx_authors_viaf; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_authors_viaf ON public.authors USING btree (viaf_id);


--
-- Name: idx_block_lineage_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_block_lineage_entity ON public.block_lineage USING btree (entity_type, entity_id);


--
-- Name: idx_block_lineage_reverse; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_block_lineage_reverse ON public.block_lineage USING btree (entity_type, entity_id, new_anchor_id) WHERE (new_anchor_id IS NOT NULL);


--
-- Name: idx_book_topic_topic; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_book_topic_topic ON public.book_topic USING btree (topic_id);


--
-- Name: idx_bookables_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bookables_entity ON public.bookables USING btree (bookable_type, bookable_id, role);


--
-- Name: idx_bookers_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bookers_metadata_gin ON public.bookers USING gin (metadata);


--
-- Name: idx_bookers_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bookers_slug ON public.bookers USING btree (slug);


--
-- Name: idx_bookers_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bookers_type ON public.bookers USING btree (type);


--
-- Name: idx_books_author_death_year; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_books_author_death_year ON public.books USING btree (author_death_hijri_year);


--
-- Name: idx_books_canonical_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_books_canonical_urn ON public.books USING btree (canonical_urn);


--
-- Name: idx_books_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_books_created_at ON public.books USING btree (created_at);


--
-- Name: idx_books_is_restricted; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_books_is_restricted ON public.books USING btree (status, id) WHERE (is_restricted = true);


--
-- Name: idx_books_language_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_books_language_status ON public.books USING btree (original_language_id, status);


--
-- Name: idx_books_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_books_metadata_gin ON public.books USING gin (metadata);


--
-- Name: idx_books_status_featured; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_books_status_featured ON public.books USING btree (status, is_featured);


--
-- Name: idx_categories_deleted_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_deleted_at ON public.categories USING btree (deleted_at);


--
-- Name: idx_categories_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_order ON public.categories USING btree (parent_id, order_index);


--
-- Name: idx_categories_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_parent ON public.categories USING btree (parent_id);


--
-- Name: idx_categories_path_gist; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categories_path_gist ON public.categories USING gist (path);


--
-- Name: idx_categorizables_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_categorizables_entity ON public.categorizables USING btree (entity_type, entity_id);


--
-- Name: idx_collectables_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_collectables_entity ON public.collectables USING btree (entity_type, entity_id);


--
-- Name: idx_collections_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_collections_slug ON public.collections USING btree (slug);


--
-- Name: idx_collections_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_collections_user ON public.collections USING btree (user_id, is_public);


--
-- Name: idx_comments_entity_anchor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_comments_entity_anchor ON public.comments USING btree (entity_type, entity_id, anchor_id);


--
-- Name: idx_comments_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_comments_parent ON public.comments USING btree (parent_id);


--
-- Name: idx_comments_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_comments_status ON public.comments USING btree (status, is_internal);


--
-- Name: idx_comments_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_comments_user ON public.comments USING btree (user_id);


--
-- Name: idx_content_nodes_canonical_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_canonical_urn ON public.content_nodes USING btree (canonical_urn);


--
-- Name: idx_content_nodes_depth; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_depth ON public.content_nodes USING btree (depth);


--
-- Name: idx_content_nodes_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_entity ON public.content_nodes USING btree (entity_type, entity_id);


--
-- Name: idx_content_nodes_folio; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_folio ON public.content_nodes USING btree (entity_id, folio_number, folio_side) WHERE (folio_number IS NOT NULL);


--
-- Name: idx_content_nodes_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_hash ON public.content_nodes USING btree (content_hash);


--
-- Name: idx_content_nodes_json_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_json_gin ON public.content_nodes USING gin (content_json);


--
-- Name: idx_content_nodes_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_metadata_gin ON public.content_nodes USING gin (metadata);


--
-- Name: idx_content_nodes_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_parent ON public.content_nodes USING btree (parent_id, "order");


--
-- Name: idx_content_nodes_path_gist; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_path_gist ON public.content_nodes USING gist (path);


--
-- Name: idx_content_nodes_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_time ON public.content_nodes USING btree (entity_id, start_ms) WHERE (start_ms IS NOT NULL);


--
-- Name: idx_content_nodes_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_content_nodes_type ON public.content_nodes USING btree (entity_type, type);


--
-- Name: idx_deletions_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_deletions_date ON public.deletions USING btree (deleted_at);


--
-- Name: idx_deletions_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_deletions_entity ON public.deletions USING btree (entity_type, entity_id);


--
-- Name: idx_deletions_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_deletions_user ON public.deletions USING btree (user_id);


--
-- Name: idx_document_locks_expires; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_document_locks_expires ON public.document_locks USING btree (expires_at);


--
-- Name: idx_klinks_relation; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_klinks_relation ON public.knowledge_links USING btree (relation_type);


--
-- Name: idx_klinks_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_klinks_source ON public.knowledge_links USING btree (source_type, source_id, source_anchor_id);


--
-- Name: idx_klinks_source_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_klinks_source_urn ON public.knowledge_links USING btree (source_urn);


--
-- Name: idx_klinks_target; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_klinks_target ON public.knowledge_links USING btree (target_type, target_id, target_anchor_id);


--
-- Name: idx_klinks_target_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_klinks_target_urn ON public.knowledge_links USING btree (target_urn);


--
-- Name: idx_languages_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_languages_code ON public.languages USING btree (code);


--
-- Name: idx_manuscripts_book_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_book_status ON public.manuscripts USING btree (book_id, status);


--
-- Name: idx_manuscripts_canonical_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_canonical_urn ON public.manuscripts USING btree (canonical_urn);


--
-- Name: idx_manuscripts_catalog; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_catalog ON public.manuscripts USING btree (catalog_number);


--
-- Name: idx_manuscripts_century_script; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_century_script ON public.manuscripts USING btree (century, script_type);


--
-- Name: idx_manuscripts_codicological_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_codicological_gin ON public.manuscripts USING gin (codicological_records);


--
-- Name: idx_manuscripts_composite; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_composite ON public.manuscripts USING btree (composite_parent_id, composite_order);


--
-- Name: idx_manuscripts_is_restricted; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_is_restricted ON public.manuscripts USING btree (status, id) WHERE (is_restricted = true);


--
-- Name: idx_manuscripts_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_metadata_gin ON public.manuscripts USING gin (metadata);


--
-- Name: idx_manuscripts_repo_shelf; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_repo_shelf ON public.manuscripts USING btree (repository, shelf_mark);


--
-- Name: idx_manuscripts_year_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_manuscripts_year_status ON public.manuscripts USING btree (copy_hijri_year, status);


--
-- Name: idx_matn_nodes_author; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matn_nodes_author ON public.matn_nodes USING btree (author_id);


--
-- Name: idx_matn_nodes_bayt; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matn_nodes_bayt ON public.matn_nodes USING btree (bayt_number);


--
-- Name: idx_matn_nodes_canonical_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matn_nodes_canonical_urn ON public.matn_nodes USING btree (canonical_urn);


--
-- Name: idx_matn_nodes_commentaries_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matn_nodes_commentaries_gin ON public.matn_nodes USING gin (commentaries);


--
-- Name: idx_matn_nodes_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matn_nodes_entity ON public.matn_nodes USING btree (matn_entity_type, matn_entity_id);


--
-- Name: idx_matn_nodes_parent_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matn_nodes_parent_order ON public.matn_nodes USING btree (parent_id, order_index);


--
-- Name: idx_matn_nodes_path_gist; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matn_nodes_path_gist ON public.matn_nodes USING gist (path);


--
-- Name: idx_matn_nodes_type_style; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_matn_nodes_type_style ON public.matn_nodes USING btree (type, matn_style);


--
-- Name: idx_node_redirects_target; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_node_redirects_target ON public.node_redirects USING btree (node_id);


--
-- Name: idx_node_revisions_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_node_revisions_hash ON public.node_revisions USING btree (node_type, node_id, content_hash);


--
-- Name: idx_notes_node_anchor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notes_node_anchor ON public.notes USING btree (node_id, anchor_id);


--
-- Name: idx_notes_user_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notes_user_entity ON public.notes USING btree (user_id, entity_type, entity_id);


--
-- Name: idx_pending_tree_ops; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_pending_tree_ops ON public.pending_tree_operations USING btree (status, created_at) WHERE ((status)::text = 'pending'::text);


--
-- Name: idx_publishers_country; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_publishers_country ON public.publishers USING btree (country_code);


--
-- Name: idx_publishers_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_publishers_metadata_gin ON public.publishers USING gin (metadata);


--
-- Name: idx_publishers_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_publishers_slug ON public.publishers USING btree (slug);


--
-- Name: idx_quran_ayahs_canonical_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_quran_ayahs_canonical_urn ON public.quran_ayahs USING btree (canonical_urn);


--
-- Name: idx_quran_ayahs_imlaei_trgm; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_quran_ayahs_imlaei_trgm ON public.quran_ayahs USING gin (text_imlaei public.gin_trgm_ops);


--
-- Name: idx_quran_ayahs_juz_page; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_quran_ayahs_juz_page ON public.quran_ayahs USING btree (juz, page);


--
-- Name: idx_quran_ayahs_surah_ayah; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_quran_ayahs_surah_ayah ON public.quran_ayahs USING btree (surah_id, ayah_number);


--
-- Name: idx_quran_ayahs_uuid; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_quran_ayahs_uuid ON public.quran_ayahs USING btree (uuid);


--
-- Name: idx_reading_positions_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_reading_positions_entity ON public.reading_positions USING btree (entity_type, entity_id);


--
-- Name: idx_reading_positions_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_reading_positions_user ON public.reading_positions USING btree (user_id, last_read_at);


--
-- Name: idx_revisions_author; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_revisions_author ON public.node_revisions USING btree (created_by);


--
-- Name: idx_revisions_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_revisions_hash ON public.node_revisions USING btree (node_id, content_hash);


--
-- Name: idx_revisions_node; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_revisions_node ON public.node_revisions USING btree (node_id, version_number DESC);


--
-- Name: idx_seriables_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_seriables_entity ON public.seriables USING btree (entity_type, entity_id);


--
-- Name: idx_series_author; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_series_author ON public.series USING btree (author_id);


--
-- Name: idx_series_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_series_slug ON public.series USING btree (slug);


--
-- Name: idx_shelves_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shelves_slug ON public.shelves USING btree (slug);


--
-- Name: idx_studio_locks_expires; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_studio_locks_expires ON public.studio_locks USING btree (expires_at);


--
-- Name: idx_taggables_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_taggables_entity ON public.taggables USING btree (entity_type, entity_id);


--
-- Name: idx_tags_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tags_type ON public.tags USING btree (type);


--
-- Name: idx_topics_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_topics_parent ON public.topics USING btree (parent_id);


--
-- Name: idx_topics_path_gist; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_topics_path_gist ON public.topics USING gist (path);


--
-- Name: idx_users_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_created_at ON public.users USING btree (created_at);


--
-- Name: idx_users_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_metadata_gin ON public.users USING gin (metadata);


--
-- Name: idx_versions_default; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_versions_default ON public.versions USING btree (versionable_id, is_default) WHERE (is_default IS TRUE);


--
-- Name: idx_versions_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_versions_entity ON public.versions USING btree (versionable_type, versionable_id);


--
-- Name: idx_versions_isbn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_versions_isbn ON public.versions USING btree (isbn) WHERE (isbn IS NOT NULL);


--
-- Name: idx_versions_publisher; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_versions_publisher ON public.versions USING btree (publisher_id);


--
-- Name: idx_videos_audio_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_videos_audio_status ON public.videos USING btree (audio_id, status);


--
-- Name: idx_videos_book_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_videos_book_status ON public.videos USING btree (book_id, status);


--
-- Name: idx_videos_canonical_urn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_videos_canonical_urn ON public.videos USING btree (canonical_urn);


--
-- Name: idx_videos_content_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_videos_content_status ON public.videos USING btree (content_type, status);


--
-- Name: idx_videos_external_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_videos_external_id ON public.videos USING btree (external_id);


--
-- Name: idx_videos_is_restricted; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_videos_is_restricted ON public.videos USING btree (status, id) WHERE (is_restricted = true);


--
-- Name: idx_videos_metadata_gin; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_videos_metadata_gin ON public.videos USING gin (metadata);


--
-- Name: idx_videos_series_season_ep; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_videos_series_season_ep ON public.videos USING btree (series_id, season_number, episode_number);


--
-- Name: idx_videos_year_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_videos_year_status ON public.videos USING btree (recording_hijri_year, status);


--
-- Name: jobs_queue_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX jobs_queue_index ON public.jobs USING btree (queue);


--
-- Name: participant_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX participant_index ON public.agent_conversation_messages USING btree (participant_type, participant_id, agent);


--
-- Name: participant_updated_at_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX participant_updated_at_index ON public.agent_conversations USING btree (participant_type, participant_id, updated_at);


--
-- Name: personal_access_tokens_expires_at_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX personal_access_tokens_expires_at_index ON public.personal_access_tokens USING btree (expires_at);


--
-- Name: personal_access_tokens_tokenable_type_tokenable_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX personal_access_tokens_tokenable_type_tokenable_id_index ON public.personal_access_tokens USING btree (tokenable_type, tokenable_id);


--
-- Name: sessions_last_activity_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessions_last_activity_index ON public.sessions USING btree (last_activity);


--
-- Name: sessions_user_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessions_user_id_index ON public.sessions USING btree (user_id);


--
-- Name: uniq_versions_default; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uniq_versions_default ON public.versions USING btree (versionable_type, versionable_id) WHERE (is_default IS TRUE);


--
-- Name: uq_knowledge_link_active; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_knowledge_link_active ON public.knowledge_links USING btree (source_type, source_id, source_anchor_id, target_type, target_id, target_anchor_id, relation_type) NULLS NOT DISTINCT WHERE (deleted_at IS NULL);


--
-- Name: users_is_active_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_is_active_index ON public.users USING btree (is_active);


--
-- Name: users_role_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_role_index ON public.users USING btree (role);


--
-- Name: block_lineage trg_auto_reconcile_knowledge_links; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_auto_reconcile_knowledge_links AFTER INSERT ON public.block_lineage FOR EACH ROW EXECUTE FUNCTION public.trg_auto_reconcile_knowledge_links();


--
-- Name: node_revisions trg_auto_version_node_revisions; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_auto_version_node_revisions BEFORE INSERT ON public.node_revisions FOR EACH ROW EXECUTE FUNCTION public.trg_assign_node_revision_version();


--
-- Name: categories trg_categories_path_before; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_categories_path_before BEFORE INSERT OR UPDATE OF parent_id, slug ON public.categories FOR EACH ROW EXECUTE FUNCTION public.trg_sync_category_path();


--
-- Name: content_nodes trg_content_node_before_write; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_content_node_before_write BEFORE INSERT ON public.content_nodes FOR EACH ROW EXECUTE FUNCTION public.fn_content_node_before_write();


--
-- Name: content_nodes trg_content_node_mark_parent_non_leaf; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_content_node_mark_parent_non_leaf AFTER INSERT ON public.content_nodes FOR EACH ROW EXECUTE FUNCTION public.fn_content_node_mark_parent_non_leaf();


--
-- Name: content_nodes trg_content_node_parent_id_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_content_node_parent_id_guard BEFORE UPDATE OF parent_id ON public.content_nodes FOR EACH ROW EXECUTE FUNCTION public.fn_content_node_parent_id_guard();


--
-- Name: content_nodes trg_content_node_refresh_parent_leaf; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_content_node_refresh_parent_leaf AFTER DELETE ON public.content_nodes FOR EACH ROW EXECUTE FUNCTION public.fn_content_node_refresh_parent_leaf();


--
-- Name: block_lineage trg_prevent_cyclic_block_lineage; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_prevent_cyclic_block_lineage BEFORE INSERT OR UPDATE ON public.block_lineage FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_cyclic_block_lineage();


--
-- Name: content_nodes trg_sync_content_node_soft_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_sync_content_node_soft_delete AFTER UPDATE OF deleted_at ON public.content_nodes FOR EACH ROW WHEN ((old.deleted_at IS DISTINCT FROM new.deleted_at)) EXECUTE FUNCTION public.fn_sync_content_node_soft_delete();


--
-- Name: activities activities_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: ai_usage_logs ai_usage_logs_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_usage_logs
    ADD CONSTRAINT ai_usage_logs_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: audios audios_book_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_book_id_foreign FOREIGN KEY (book_id) REFERENCES public.books(id) ON DELETE SET NULL;


--
-- Name: audios audios_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: audios audios_language_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_language_id_foreign FOREIGN KEY (language_id) REFERENCES public.languages(id) ON DELETE SET NULL;


--
-- Name: audios audios_series_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_series_id_foreign FOREIGN KEY (series_id) REFERENCES public.series(id) ON DELETE SET NULL;


--
-- Name: audios audios_transcriber_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audios
    ADD CONSTRAINT audios_transcriber_id_foreign FOREIGN KEY (transcriber_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: authorables authorables_author_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.authorables
    ADD CONSTRAINT authorables_author_id_foreign FOREIGN KEY (author_id) REFERENCES public.authors(id) ON DELETE CASCADE;


--
-- Name: book_topic book_topic_book_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.book_topic
    ADD CONSTRAINT book_topic_book_id_foreign FOREIGN KEY (book_id) REFERENCES public.books(id) ON DELETE CASCADE;


--
-- Name: book_topic book_topic_topic_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.book_topic
    ADD CONSTRAINT book_topic_topic_id_foreign FOREIGN KEY (topic_id) REFERENCES public.topics(id) ON DELETE CASCADE;


--
-- Name: bookables bookables_booker_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookables
    ADD CONSTRAINT bookables_booker_id_foreign FOREIGN KEY (booker_id) REFERENCES public.bookers(id) ON DELETE CASCADE;


--
-- Name: books books_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: books books_original_language_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_original_language_id_foreign FOREIGN KEY (original_language_id) REFERENCES public.languages(id) ON DELETE SET NULL;


--
-- Name: books books_reviewed_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_reviewed_by_foreign FOREIGN KEY (reviewed_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: books books_translation_language_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_translation_language_id_foreign FOREIGN KEY (translation_language_id) REFERENCES public.languages(id) ON DELETE SET NULL;


--
-- Name: categories categories_parent_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_parent_id_foreign FOREIGN KEY (parent_id) REFERENCES public.categories(id) ON DELETE CASCADE;


--
-- Name: categorizables categorizables_category_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categorizables
    ADD CONSTRAINT categorizables_category_id_foreign FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE CASCADE;


--
-- Name: collectables collectables_collection_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.collectables
    ADD CONSTRAINT collectables_collection_id_foreign FOREIGN KEY (collection_id) REFERENCES public.collections(id) ON DELETE CASCADE;


--
-- Name: collections collections_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.collections
    ADD CONSTRAINT collections_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: comments comments_parent_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.comments
    ADD CONSTRAINT comments_parent_id_foreign FOREIGN KEY (parent_id) REFERENCES public.comments(id) ON DELETE CASCADE;


--
-- Name: comments comments_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.comments
    ADD CONSTRAINT comments_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: content_chunks content_chunks_content_node_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_chunks
    ADD CONSTRAINT content_chunks_content_node_id_foreign FOREIGN KEY (content_node_id) REFERENCES public.content_nodes(id) ON DELETE CASCADE;


--
-- Name: content_nodes content_nodes_last_editor_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_nodes
    ADD CONSTRAINT content_nodes_last_editor_id_foreign FOREIGN KEY (last_editor_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: content_nodes content_nodes_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_nodes
    ADD CONSTRAINT content_nodes_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.content_nodes(id) DEFERRABLE INITIALLY DEFERRED;


--
-- Name: deletions deletions_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deletions
    ADD CONSTRAINT deletions_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: knowledge_links knowledge_links_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.knowledge_links
    ADD CONSTRAINT knowledge_links_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: knowledge_links knowledge_links_verified_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.knowledge_links
    ADD CONSTRAINT knowledge_links_verified_by_foreign FOREIGN KEY (verified_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: manuscripts manuscripts_base_manuscript_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_base_manuscript_id_foreign FOREIGN KEY (base_manuscript_id) REFERENCES public.manuscripts(id) ON DELETE SET NULL;


--
-- Name: manuscripts manuscripts_book_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_book_id_foreign FOREIGN KEY (book_id) REFERENCES public.books(id) ON DELETE SET NULL;


--
-- Name: manuscripts manuscripts_collated_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_collated_by_foreign FOREIGN KEY (collated_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: manuscripts manuscripts_composite_parent_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_composite_parent_id_foreign FOREIGN KEY (composite_parent_id) REFERENCES public.manuscripts(id) ON DELETE SET NULL;


--
-- Name: manuscripts manuscripts_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: manuscripts manuscripts_language_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manuscripts
    ADD CONSTRAINT manuscripts_language_id_foreign FOREIGN KEY (language_id) REFERENCES public.languages(id) ON DELETE SET NULL;


--
-- Name: matn_nodes matn_nodes_author_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_author_id_foreign FOREIGN KEY (author_id) REFERENCES public.authors(id) ON DELETE SET NULL;


--
-- Name: matn_nodes matn_nodes_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.matn_nodes
    ADD CONSTRAINT matn_nodes_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.matn_nodes(id) DEFERRABLE INITIALLY DEFERRED;


--
-- Name: node_redirects node_redirects_node_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.node_redirects
    ADD CONSTRAINT node_redirects_node_id_foreign FOREIGN KEY (node_id) REFERENCES public.content_nodes(id) ON DELETE CASCADE;


--
-- Name: node_revisions node_revisions_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.node_revisions
    ADD CONSTRAINT node_revisions_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: notes notes_node_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_node_id_foreign FOREIGN KEY (node_id) REFERENCES public.content_nodes(id) ON DELETE SET NULL;


--
-- Name: notes notes_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notes
    ADD CONSTRAINT notes_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: quran_ayahs quran_ayahs_surah_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quran_ayahs
    ADD CONSTRAINT quran_ayahs_surah_id_foreign FOREIGN KEY (surah_id) REFERENCES public.quran_surahs(id) ON DELETE RESTRICT;


--
-- Name: reading_positions reading_positions_node_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reading_positions
    ADD CONSTRAINT reading_positions_node_id_foreign FOREIGN KEY (node_id) REFERENCES public.content_nodes(id) ON DELETE SET NULL;


--
-- Name: reading_positions reading_positions_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reading_positions
    ADD CONSTRAINT reading_positions_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: seriables seriables_series_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.seriables
    ADD CONSTRAINT seriables_series_id_foreign FOREIGN KEY (series_id) REFERENCES public.series(id) ON DELETE CASCADE;


--
-- Name: series series_author_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.series
    ADD CONSTRAINT series_author_id_foreign FOREIGN KEY (author_id) REFERENCES public.authors(id) ON DELETE SET NULL;


--
-- Name: taggables taggables_tag_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.taggables
    ADD CONSTRAINT taggables_tag_id_foreign FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;


--
-- Name: topics topics_parent_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.topics
    ADD CONSTRAINT topics_parent_id_foreign FOREIGN KEY (parent_id) REFERENCES public.topics(id) ON DELETE CASCADE;


--
-- Name: versions versions_language_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_language_id_foreign FOREIGN KEY (language_id) REFERENCES public.languages(id) ON DELETE SET NULL;


--
-- Name: versions versions_publisher_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_publisher_id_foreign FOREIGN KEY (publisher_id) REFERENCES public.publishers(id) ON DELETE SET NULL;


--
-- Name: versions versions_shelf_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.versions
    ADD CONSTRAINT versions_shelf_id_foreign FOREIGN KEY (shelf_id) REFERENCES public.shelves(id) ON DELETE SET NULL;


--
-- Name: videos videos_audio_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_audio_id_foreign FOREIGN KEY (audio_id) REFERENCES public.audios(id) ON DELETE SET NULL;


--
-- Name: videos videos_book_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_book_id_foreign FOREIGN KEY (book_id) REFERENCES public.books(id) ON DELETE SET NULL;


--
-- Name: videos videos_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: videos videos_language_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_language_id_foreign FOREIGN KEY (language_id) REFERENCES public.languages(id) ON DELETE SET NULL;


--
-- Name: videos videos_series_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_series_id_foreign FOREIGN KEY (series_id) REFERENCES public.series(id) ON DELETE SET NULL;


--
-- Name: videos videos_transcriber_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.videos
    ADD CONSTRAINT videos_transcriber_id_foreign FOREIGN KEY (transcriber_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--


