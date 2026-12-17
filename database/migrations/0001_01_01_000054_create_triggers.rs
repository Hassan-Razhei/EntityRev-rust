// PostgreSQL-specific DDL is preserved verbatim from the original schema dump.
use laravel::db::Transaction;

const SQL: &str = r#"CREATE TRIGGER trg_auto_reconcile_knowledge_links AFTER INSERT ON public.block_lineage FOR EACH ROW EXECUTE FUNCTION public.trg_auto_reconcile_knowledge_links();

CREATE TRIGGER trg_auto_version_node_revisions BEFORE INSERT ON public.node_revisions FOR EACH ROW EXECUTE FUNCTION public.trg_assign_node_revision_version();

CREATE TRIGGER trg_categories_path_before BEFORE INSERT OR UPDATE OF parent_id, slug ON public.categories FOR EACH ROW EXECUTE FUNCTION public.trg_sync_category_path();

CREATE TRIGGER trg_content_node_before_write BEFORE INSERT ON public.content_nodes FOR EACH ROW EXECUTE FUNCTION public.fn_content_node_before_write();

CREATE TRIGGER trg_content_node_mark_parent_non_leaf AFTER INSERT ON public.content_nodes FOR EACH ROW EXECUTE FUNCTION public.fn_content_node_mark_parent_non_leaf();

CREATE TRIGGER trg_content_node_parent_id_guard BEFORE UPDATE OF parent_id ON public.content_nodes FOR EACH ROW EXECUTE FUNCTION public.fn_content_node_parent_id_guard();

CREATE TRIGGER trg_content_node_refresh_parent_leaf AFTER DELETE ON public.content_nodes FOR EACH ROW EXECUTE FUNCTION public.fn_content_node_refresh_parent_leaf();

CREATE TRIGGER trg_prevent_cyclic_block_lineage BEFORE INSERT OR UPDATE ON public.block_lineage FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_cyclic_block_lineage();

CREATE TRIGGER trg_sync_content_node_soft_delete AFTER UPDATE OF deleted_at ON public.content_nodes FOR EACH ROW WHEN ((old.deleted_at IS DISTINCT FROM new.deleted_at)) EXECUTE FUNCTION public.fn_sync_content_node_soft_delete();
"#;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.query(SQL).unprepared().await?;

    Ok(())
}
