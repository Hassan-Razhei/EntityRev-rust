// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE FUNCTION public.cleanup_orphaned_locks() RETURNS integer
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

CREATE FUNCTION public.fn_generate_entity_lock_key(p_namespace text, p_entity_id uuid) RETURNS bigint
    LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
BEGIN
    RETURN pg_catalog.hashtextextended(p_namespace || ':' || p_entity_id::text, 0::bigint);
END;
$$;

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
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
