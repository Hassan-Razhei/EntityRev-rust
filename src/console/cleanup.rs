use laravel::console::{Console, command};
use laravel::db;

/// Remove expired studio and document locks, and process queued tree operations.
#[command("studio:cleanup-locks")]
async fn cleanup_locks(console: &mut Console) -> laravel::Result<()> {
    let (node_locks, document_locks) = crate::actions::studio::locks::cleanup_expired_locks().await?;
    let tree_operations: Option<i32> =
        db::query!("SELECT fn_process_pending_tree_operations_batch(100) AS processed_count")
            .scalar()
            .await?;

    console.line(format!(
        "تم حذف {node_locks} قفل عقدة و{document_locks} قفل مستند منتهي الصلاحية، ومعالجة {} عملية شجرة معلّقة.",
        tree_operations.unwrap_or(0)
    ));

    Ok(())
}
