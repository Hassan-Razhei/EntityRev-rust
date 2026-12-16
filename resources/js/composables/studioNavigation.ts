// ─── Studio navigation ─────────────────────────────────────────────────────
// The studio keeps its Inertia page mounted while the active node changes, so
// every node visit preserves component state and the scroll position.

import type { StudioEntityType } from './studioContracts';

export const STUDIO_VISIT_OPTIONS = {
    preserveState: true,
    preserveScroll: true,
} as const;

/** The studio URL for an entity, optionally focused on one child node. */
export function studioVisitUrl(type: StudioEntityType, slug: string, childId: string | null = null): string {
    const base = `/studio/${encodeURIComponent(type)}/${encodeURIComponent(slug)}`;

    return childId ? `${base}/${encodeURIComponent(childId)}` : base;
}
