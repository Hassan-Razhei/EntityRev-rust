use laravel::console::{Console, command};

/// Remove expired studio and document locks, and locks held by deleted users.
#[command("studio:cleanup-locks")]
async fn cleanup_locks(console: &mut Console) -> laravel::Result<()> {
    let (node_locks, document_locks) = crate::actions::studio::locks::cleanup_expired_locks().await?;

    console.line(format!(
        "تم حذف {node_locks} قفل عقدة و{document_locks} قفل مستند منتهي الصلاحية."
    ));

    Ok(())
}
