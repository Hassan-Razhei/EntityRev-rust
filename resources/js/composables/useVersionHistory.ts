// ─── Version history ──────────────────────────────────────────────────────
// Reads, previews and restores one studio node's revisions. Accepts plain
// values or refs, and resets itself whenever the node or its entity changes.

import { computed, ref, unref, watch, type MaybeRef } from 'vue';

import { requestJson, StudioApiError } from './studioApi';
import { useStudioLock } from './studioLock';

const NO_ACTIVE_LOCK_MESSAGE = 'لا يوجد قفل نشط لهذه العقدة.';
const INVALID_VERSION_MESSAGE = 'رقم النسخة غير صالح.';

/** One revision as returned by the version show endpoint. */
export interface VersionPreview {
    version_number: number;
    created_at: string;
    change_summary: string | null;
    title: string;
    content_html: string | null;
    content_json: unknown;
    plain_text: string | null;
    word_count: number;
    char_count: number;
    content_hash: string;
}

export interface UseVersionHistoryOptions {
    type: MaybeRef<string>;
    slug: MaybeRef<string>;
    nodeId: MaybeRef<string | null>;
}

function resolveErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof StudioApiError) {
        const payload = error.payload;

        if (payload && typeof payload === 'object') {
            const message = (payload as { message?: unknown }).message;

            if (typeof message === 'string' && message) {
                return message;
            }
        }

        return error.message || fallback;
    }

    if (error instanceof Error && error.message) {
        return error.message;
    }

    return fallback;
}

export function useVersionHistory({ type, slug, nodeId }: UseVersionHistoryOptions) {
    const lockState = useStudioLock();

    const selectedVersion = ref<number | null>(null);
    const preview = ref<VersionPreview | null>(null);
    const isLoadingPreview = ref(false);
    const isRestoring = ref(false);
    const error = ref<string | null>(null);

    let previewRequestId = 0;
    let restoreRequestId = 0;

    const currentType = (): string => unref(type);
    const currentSlug = (): string => unref(slug);
    const currentNodeId = (): string | null => unref(nodeId);

    const hasMatchingLock = computed(() => lockState.isLocked.value && lockState.nodeId.value === currentNodeId());

    function reset(): void {
        previewRequestId += 1;
        restoreRequestId += 1;
        selectedVersion.value = null;
        preview.value = null;
        isLoadingPreview.value = false;
        isRestoring.value = false;
        error.value = null;
    }

    watch(
        () => [currentType(), currentSlug(), currentNodeId()],
        () => reset(),
    );

    function versionUrl(versionNumber: number): string {
        return `/studio/${encodeURIComponent(currentType())}/${encodeURIComponent(currentSlug())}/${encodeURIComponent(currentNodeId() ?? '')}/versions/${versionNumber}`;
    }

    async function loadPreview(versionNumber: number): Promise<VersionPreview | null> {
        const normalizedVersion = Number(versionNumber);

        if (!Number.isInteger(normalizedVersion) || normalizedVersion < 1) {
            error.value = INVALID_VERSION_MESSAGE;

            return null;
        }

        if (selectedVersion.value === normalizedVersion && preview.value?.version_number === normalizedVersion) {
            return preview.value;
        }

        if (isLoadingPreview.value && selectedVersion.value === normalizedVersion) {
            return null;
        }

        const requestId = ++previewRequestId;
        selectedVersion.value = normalizedVersion;
        preview.value = null;
        error.value = null;
        isLoadingPreview.value = true;

        try {
            const data = await requestJson<VersionPreview>(versionUrl(normalizedVersion));

            if (requestId !== previewRequestId) {
                return null;
            }

            preview.value = data;

            return data;
        } catch (caughtError) {
            if (requestId !== previewRequestId) {
                return null;
            }

            error.value = resolveErrorMessage(caughtError, 'تعذر تحميل معاينة النسخة.');

            return null;
        } finally {
            if (requestId === previewRequestId) {
                isLoadingPreview.value = false;
            }
        }
    }

    async function restore(versionNumber: number): Promise<boolean> {
        const normalizedVersion = Number(versionNumber);

        if (!Number.isInteger(normalizedVersion) || normalizedVersion < 1) {
            error.value = INVALID_VERSION_MESSAGE;

            return false;
        }

        if (!hasMatchingLock.value) {
            error.value = NO_ACTIVE_LOCK_MESSAGE;

            return false;
        }

        if (isRestoring.value) {
            return false;
        }

        const requestId = ++restoreRequestId;
        isRestoring.value = true;
        error.value = null;

        try {
            await requestJson(`${versionUrl(normalizedVersion)}/restore`, {
                method: 'POST',
                body: { lock_token: lockState.lockToken.value },
            });

            return requestId === restoreRequestId;
        } catch (caughtError) {
            if (requestId !== restoreRequestId) {
                return false;
            }

            if (caughtError instanceof StudioApiError && caughtError.status === 423) {
                lockState.setConflict(caughtError.payload);
                error.value = resolveErrorMessage(caughtError, 'تعذر استرجاع النسخة بسبب تعارض في القفل.');
            } else {
                error.value = resolveErrorMessage(caughtError, 'تعذر استرجاع النسخة.');
            }

            return false;
        } finally {
            if (requestId === restoreRequestId) {
                isRestoring.value = false;
            }
        }
    }

    return {
        selectedVersion,
        preview,
        isLoadingPreview,
        isRestoring,
        error,
        hasMatchingLock,
        loadPreview,
        restore,
        reset,
    };
}
