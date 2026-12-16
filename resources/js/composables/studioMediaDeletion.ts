// ─── Studio media deletion ────────────────────────────────────────────────
// Props refreshed after a media segment is created, updated or deleted.
//
// The studio must stay on its current route: only the data that can change is
// reloaded, never the whole page and never a redirect to the full view.

export const STUDIO_MEDIA_DELETED_PROPS = [
    'entity',
    'nodes',
    'content_node',
    'editor_content',
    'full_content',
    'is_full_view',
    'active_child_id',
    'content_versions',
    'content_versions_count',
] as const;

/** The router surface this helper needs, kept narrow so it stays mockable. */
export interface ReloadingRouter {
    reload: (options: { only: string[] }) => void;
}

export function reloadAfterMediaDeletion(router: ReloadingRouter): void {
    router.reload({ only: [...STUDIO_MEDIA_DELETED_PROPS] });
}
