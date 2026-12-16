// ─── Version summaries ─────────────────────────────────────────────────────
// Fetches a node's revision summaries on demand and keeps them in sync with
// the page props when Inertia reloads them. Never fetches full revision bodies.

import { ref, unref, watch, type MaybeRef } from 'vue';

import { failureMessage, requestJson } from './studioApi';
import type { VersionSummary } from './studioContracts';

export interface UseVersionSummariesOptions {
    type: MaybeRef<string>;
    slug: MaybeRef<string>;
    nodeId: MaybeRef<string | null>;
    initialVersions?: MaybeRef<VersionSummary[]>;
    initialCount?: MaybeRef<number>;
}

interface VersionSummariesPayload {
    contentVersions?: VersionSummary[];
    contentVersionsCount?: number;
}

export function useVersionSummaries({
    type,
    slug,
    nodeId,
    initialVersions = [],
    initialCount = 0,
}: UseVersionSummariesOptions) {
    const versions = ref<VersionSummary[]>(unref(initialVersions) ?? []);
    const count = ref<number>(unref(initialCount) ?? 0);
    const isLoading = ref(false);
    const error = ref<string | null>(null);

    let requestId = 0;

    watch(
        () => unref(initialVersions),
        (value) => {
            versions.value = value ?? [];
        },
    );

    watch(
        () => unref(initialCount),
        (value) => {
            count.value = value ?? 0;
        },
    );

    watch(
        () => [unref(type), unref(slug), unref(nodeId)],
        () => {
            requestId += 1;
            versions.value = [];
            count.value = 0;
            isLoading.value = false;
            error.value = null;
        },
    );

    async function load(): Promise<boolean> {
        const targetNodeId = unref(nodeId);

        if (!targetNodeId) {
            return false;
        }

        const currentRequestId = ++requestId;
        isLoading.value = true;
        error.value = null;

        try {
            const data = await requestJson<VersionSummariesPayload>(
                `/studio/${encodeURIComponent(unref(type))}/${encodeURIComponent(unref(slug))}/${encodeURIComponent(targetNodeId)}/versions`,
            );

            if (currentRequestId !== requestId) {
                return false;
            }

            versions.value = data?.contentVersions ?? [];
            count.value = data?.contentVersionsCount ?? 0;

            return true;
        } catch (caughtError) {
            if (currentRequestId !== requestId) {
                return false;
            }

            error.value = failureMessage(caughtError);

            return false;
        } finally {
            if (currentRequestId === requestId) {
                isLoading.value = false;
            }
        }
    }

    return { versions, count, isLoading, error, load };
}
