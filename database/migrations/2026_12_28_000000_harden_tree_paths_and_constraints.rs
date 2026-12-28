// Forward-only hardening for tree paths, integrity checks and cockpit list indexes.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE OR REPLACE FUNCTION public.trg_sync_category_path() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
DECLARE
    parent_path LTREE;
    parent_depth INTEGER;
    clean_slug TEXT;
    new_path LTREE;
    new_depth INTEGER;
BEGIN
    clean_slug := replace(replace(NEW.slug, '-', '_'), '.', '_');

    IF NEW.parent_id IS NULL THEN
        new_path := text2ltree(clean_slug);
        new_depth := 0;
    ELSE
        SELECT path, depth INTO parent_path, parent_depth FROM categories WHERE id = NEW.parent_id;

        IF parent_path IS NOT NULL THEN
            new_path := parent_path || text2ltree(clean_slug);
            new_depth := COALESCE(parent_depth, 0) + 1;
        ELSE
            new_path := text2ltree(clean_slug);
            new_depth := 0;
        END IF;
    END IF;

    NEW.path := new_path;
    NEW.depth := new_depth;

    IF TG_OP = 'UPDATE' AND OLD.path IS NOT NULL AND new_path IS DISTINCT FROM OLD.path THEN
        UPDATE categories
        SET path = new_path || subpath(path, nlevel(OLD.path)),
            depth = depth + (new_depth - OLD.depth)
        WHERE id <> OLD.id AND path <@ OLD.path;
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_sync_topic_path() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
DECLARE
    parent_path LTREE;
    clean_slug TEXT;
    new_path LTREE;
BEGIN
    clean_slug := replace(replace(NEW.slug, '-', '_'), '.', '_');

    IF NEW.parent_id IS NULL THEN
        new_path := text2ltree(clean_slug);
    ELSE
        SELECT path INTO parent_path FROM topics WHERE id = NEW.parent_id;

        IF parent_path IS NOT NULL THEN
            new_path := parent_path || text2ltree(clean_slug);
        ELSE
            new_path := text2ltree(clean_slug);
        END IF;
    END IF;

    NEW.path := new_path;

    IF TG_OP = 'UPDATE' AND OLD.path IS NOT NULL AND new_path IS DISTINCT FROM OLD.path THEN
        UPDATE topics
        SET path = new_path || subpath(path, nlevel(OLD.path))
        WHERE id <> OLD.id AND path <@ OLD.path;
    END IF;

    RETURN NEW;
END;
$$;

WITH RECURSIVE topic_tree AS (
    SELECT id, text2ltree(replace(replace(slug, '-', '_'), '.', '_')) AS computed_path
    FROM public.topics
    WHERE parent_id IS NULL
    UNION ALL
    SELECT child.id, parent.computed_path || text2ltree(replace(replace(child.slug, '-', '_'), '.', '_'))
    FROM public.topics child
    JOIN topic_tree parent ON child.parent_id = parent.id
)
UPDATE public.topics topic
SET path = topic_tree.computed_path
FROM topic_tree
WHERE topic.id = topic_tree.id;

WITH RECURSIVE category_tree AS (
    SELECT id, text2ltree(replace(replace(slug, '-', '_'), '.', '_')) AS computed_path, 0 AS computed_depth
    FROM public.categories
    WHERE parent_id IS NULL
    UNION ALL
    SELECT
        child.id,
        parent.computed_path || text2ltree(replace(replace(child.slug, '-', '_'), '.', '_')),
        parent.computed_depth + 1
    FROM public.categories child
    JOIN category_tree parent ON child.parent_id = parent.id
)
UPDATE public.categories category
SET path = category_tree.computed_path, depth = category_tree.computed_depth
FROM category_tree
WHERE category.id = category_tree.id;

CREATE TRIGGER trg_topics_path_before
    BEFORE INSERT OR UPDATE OF parent_id, slug ON public.topics
    FOR EACH ROW EXECUTE FUNCTION public.trg_sync_topic_path();

ALTER TABLE public.comments
    ADD CONSTRAINT chk_comments_entity_type
    CHECK (entity_type IN ('book', 'manuscript', 'audio', 'video', 'content_node'));

ALTER TABLE public.notes
    ADD CONSTRAINT chk_notes_entity_type
    CHECK (entity_type IN ('book', 'manuscript', 'audio', 'video', 'content_node'));

ALTER TABLE public.users
    ADD CONSTRAINT chk_users_role
    CHECK (role IN (
        'super_admin', 'system_auditor', 'backup_operator', 'chief_editor', 'editor', 'cataloger',
        'transcriber', 'academic_reviewer', 'verified_researcher', 'researcher', 'subscriber', 'guest'
    ));

CREATE UNIQUE INDEX uq_collections_slug ON public.collections USING btree (slug) WHERE (slug IS NOT NULL);
CREATE UNIQUE INDEX uq_content_nodes_entity_slug ON public.content_nodes USING btree (entity_type, entity_id, slug);
CREATE INDEX idx_comments_feed ON public.comments USING btree (created_at DESC, id DESC) WHERE (deleted_at IS NULL);
CREATE INDEX idx_notes_feed ON public.notes USING btree (created_at DESC, id DESC) WHERE (deleted_at IS NULL);
CREATE INDEX idx_content_nodes_entity_order ON public.content_nodes USING btree (entity_type, entity_id, "order", created_at);
CREATE INDEX idx_node_revisions_lookup ON public.node_revisions USING btree (node_type, node_id, version_number DESC);
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
