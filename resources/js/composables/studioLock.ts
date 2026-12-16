// ─── Studio node lock ──────────────────────────────────────────────────────
// Shared lock state for the studio editor. State lives at module level so a
// layout and a status bar see the same lease, and only one heartbeat timer
// exists no matter how many components call the composable.

import { computed, getCurrentScope, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue';

import { requestJson, StudioApiError, xsrfToken } from './studioApi';
import { STUDIO_LOCK_HEARTBEAT_SECONDS } from './studioContracts';
import type { StudioLockConflict, StudioLockPayload } from './studioContracts';

const STUDIO_LOCK_NODE_ID_PATTERN = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/** How long a keepalive release may take before the browser drops it. */
export const STUDIO_LOCK_RELEASE_TIMEOUT_MS = 1500;

/** Whether a node id is a UUID the studio lock can be attached to. */
export function isStudioLockableNodeId(value: unknown): boolean {
    return typeof value === 'string' && value !== 'full' && STUDIO_LOCK_NODE_ID_PATTERN.test(value);
}

export interface StudioLockNodeOptions {
    isFullView?: boolean;
    currentContentNodeId?: string | null;
    contentNodeId?: string | null;
    legacyContentNodeId?: string | null;
    activeChildId?: string | null;
}

/**
 * Pick the node a lock may attach to.
 *
 * The full view locks no single node, and invalid ids (a slug, `full`) are
 * never sent because the server rejects anything that is not a UUID.
 */
export function resolveStudioLockNodeId({
    isFullView = false,
    currentContentNodeId = null,
    contentNodeId = null,
    legacyContentNodeId = null,
    activeChildId = null,
}: StudioLockNodeOptions = {}): string | null {
    if (isFullView) {
        return null;
    }

    const candidate = currentContentNodeId || contentNodeId || legacyContentNodeId || activeChildId;

    if (!isStudioLockableNodeId(candidate)) {
        return null;
    }

    return candidate;
}

export type StudioLockStatus = 'idle' | 'acquiring' | 'locked' | 'conflict' | 'error';

export interface StudioLock {
    lockToken: Ref<string | null>;
    expiresAt: Ref<string | null>;
    heartbeatInterval: Ref<number>;
    status: Ref<StudioLockStatus>;
    conflict: Ref<StudioLockConflict | null>;
    nodeId: Ref<string | null>;
    errorMessage: Ref<string | null>;
    isLocked: ComputedRef<boolean>;
    isAcquiring: ComputedRef<boolean>;
    hasConflict: ComputedRef<boolean>;
    acquire: (targetNodeId?: string | null) => Promise<void>;
    release: (options?: { keepalive?: boolean }) => Promise<boolean>;
    stopHeartbeat: () => void;
    reset: () => void;
    setConflict: (payload: unknown) => void;
}

const lockToken = ref<string | null>(null);
const expiresAt = ref<string | null>(null);
const heartbeatInterval = ref<number>(STUDIO_LOCK_HEARTBEAT_SECONDS);
const status = ref<StudioLockStatus>('idle');
const conflict = ref<StudioLockConflict | null>(null);
const nodeId = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

const isLocked = computed(() => status.value === 'locked' && Boolean(lockToken.value));
const isAcquiring = computed(() => status.value === 'acquiring');
const hasConflict = computed(() => status.value === 'conflict');

let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let heartbeatInFlight = false;
let requestGeneration = 0;
let activeConsumers = 0;

export function stopHeartbeat(): void {
    if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }

    heartbeatInFlight = false;
}

function clearLockState(): void {
    lockToken.value = null;
    expiresAt.value = null;
    heartbeatInterval.value = STUDIO_LOCK_HEARTBEAT_SECONDS;
    conflict.value = null;
    errorMessage.value = null;
}

export function resetStudioLock(): void {
    requestGeneration += 1;
    stopHeartbeat();
    clearLockState();
    nodeId.value = null;
    status.value = 'idle';
}

function normalizeConflict(payload: unknown): StudioLockConflict {
    const record = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;

    return {
        message: typeof record.message === 'string' ? record.message : 'القفل محجوز لمستخدم آخر',
        code: 'lock_conflict',
        locked_by: typeof record.locked_by === 'string' ? record.locked_by : null,
        expires_at: typeof record.expires_at === 'string' ? record.expires_at : null,
    };
}

interface ErrorResponse {
    status?: number;
    data?: unknown;
}

function errorStatus(error: unknown): number | null {
    if (error instanceof StudioApiError) {
        return error.status;
    }

    const response = (error as { response?: ErrorResponse } | null)?.response;

    return typeof response?.status === 'number' ? response.status : null;
}

function errorPayload(error: unknown): unknown {
    if (error instanceof StudioApiError) {
        return error.payload;
    }

    return (error as { response?: ErrorResponse } | null)?.response?.data;
}

function resolveErrorMessage(error: unknown, fallback: string): string {
    const payload = errorPayload(error);

    if (payload && typeof payload === 'object') {
        const message = (payload as { message?: unknown }).message;

        if (typeof message === 'string' && message) {
            return message;
        }
    }

    if (error instanceof Error && error.message) {
        return error.message;
    }

    return fallback;
}

export function setStudioLockConflict(payload: unknown): void {
    conflict.value = normalizeConflict(payload);
    lockToken.value = null;
    expiresAt.value = null;
    status.value = 'conflict';
    stopHeartbeat();
}

async function sendHeartbeat(generation: number): Promise<void> {
    if (generation !== requestGeneration || status.value !== 'locked') {
        return;
    }

    if (!lockToken.value || !nodeId.value || heartbeatInFlight) {
        return;
    }

    const token = lockToken.value;
    const targetNodeId = nodeId.value;
    heartbeatInFlight = true;

    try {
        const data = await requestJson<StudioLockPayload>(
            `/api/studio/locks/${encodeURIComponent(targetNodeId)}/heartbeat`,
            { method: 'POST', body: { lock_token: token } },
        );

        if (generation !== requestGeneration) {
            return;
        }

        lockToken.value = data?.lock_token ?? token;
        expiresAt.value = data?.expires_at ?? expiresAt.value;

        const nextInterval = Number(data?.heartbeat_interval);

        if (Number.isFinite(nextInterval) && nextInterval > 0 && nextInterval !== heartbeatInterval.value) {
            startHeartbeat(nextInterval);
        }
    } catch (error) {
        if (generation !== requestGeneration) {
            return;
        }

        if (errorStatus(error) === 423) {
            conflict.value = normalizeConflict(errorPayload(error));
            lockToken.value = null;
            expiresAt.value = null;
            status.value = 'conflict';
        } else {
            errorMessage.value = resolveErrorMessage(error, 'تعذر تجديد قفل الاستوديو.');
            status.value = 'error';
        }

        stopHeartbeat();
    } finally {
        if (generation === requestGeneration) {
            heartbeatInFlight = false;
        }
    }
}

function startHeartbeat(intervalSeconds: number | string | null | undefined): void {
    stopHeartbeat();

    const seconds = Number(intervalSeconds);
    const safeInterval = Number.isFinite(seconds) && seconds > 0 ? seconds : STUDIO_LOCK_HEARTBEAT_SECONDS;

    heartbeatInterval.value = safeInterval;
    const generation = requestGeneration;

    heartbeatTimer = setInterval(() => {
        void sendHeartbeat(generation);
    }, safeInterval * 1000);
}

async function acquire(targetNodeId?: string | null): Promise<void> {
    if (!targetNodeId) {
        errorMessage.value = 'معرّف العقدة مطلوب لحجز القفل.';
        status.value = 'error';

        return;
    }

    const generation = ++requestGeneration;

    stopHeartbeat();
    clearLockState();

    nodeId.value = targetNodeId;
    status.value = 'acquiring';

    try {
        const data = await requestJson<StudioLockPayload>('/api/studio/locks', {
            method: 'POST',
            body: { node_id: targetNodeId },
        });

        if (generation !== requestGeneration) {
            return;
        }

        lockToken.value = data?.lock_token ?? null;
        expiresAt.value = data?.expires_at ?? null;

        if (!lockToken.value) {
            errorMessage.value = 'استجابة قفل غير مكتملة.';
            status.value = 'error';

            return;
        }

        status.value = 'locked';
        startHeartbeat(data?.heartbeat_interval);
    } catch (error) {
        if (generation !== requestGeneration) {
            return;
        }

        if (errorStatus(error) === 423) {
            conflict.value = normalizeConflict(errorPayload(error));
            lockToken.value = null;
            expiresAt.value = null;
            status.value = 'conflict';
        } else {
            errorMessage.value = resolveErrorMessage(error, 'تعذر حجز قفل الاستوديو.');
            status.value = 'error';
        }

        stopHeartbeat();
    }
}

function keepaliveHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };
    const token = xsrfToken();

    if (token) {
        headers['X-XSRF-TOKEN'] = token;
    }

    return headers;
}

/**
 * Release a lock while the page is being torn down: fetch with keepalive
 * reaches the server even if the browser leaves the page first.
 */
async function releaseWithKeepalive(targetNodeId: string, token: string): Promise<void> {
    if (typeof fetch !== 'function') {
        await requestJson(`/api/studio/locks/${encodeURIComponent(targetNodeId)}`, {
            method: 'DELETE',
            body: { lock_token: token },
        });

        return;
    }

    const response = await fetch(`/api/studio/locks/${encodeURIComponent(targetNodeId)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        keepalive: true,
        headers: keepaliveHeaders(),
        body: JSON.stringify({ lock_token: token }),
    });

    if (response.ok || response.status === 404) {
        return;
    }

    const payload = await response.json().catch(() => null);
    const error = new Error(
        (payload as { message?: string } | null)?.message ?? 'تعذر تحرير قفل الاستوديو.',
    ) as Error & { response?: ErrorResponse };

    error.response = { status: response.status, data: payload ?? {} };

    throw error;
}

async function release({ keepalive = false }: { keepalive?: boolean } = {}): Promise<boolean> {
    const token = lockToken.value;
    const targetNodeId = nodeId.value;
    const generation = ++requestGeneration;

    stopHeartbeat();
    clearLockState();

    nodeId.value = null;
    status.value = 'idle';

    if (!token || !targetNodeId) {
        return true;
    }

    try {
        if (keepalive) {
            await releaseWithKeepalive(targetNodeId, token);
        } else {
            await requestJson(`/api/studio/locks/${encodeURIComponent(targetNodeId)}`, {
                method: 'DELETE',
                body: { lock_token: token },
            });
        }

        return true;
    } catch (error) {
        if (generation !== requestGeneration) {
            return false;
        }

        const payload = errorPayload(error);
        const message = payload && typeof payload === 'object' ? (payload as { message?: unknown }).message : null;

        errorMessage.value = typeof message === 'string' && message ? message : 'تعذر تحرير قفل الاستوديو.';

        return false;
    }
}

export function useStudioLock(): StudioLock {
    if (getCurrentScope()) {
        activeConsumers += 1;

        onScopeDispose(() => {
            activeConsumers = Math.max(0, activeConsumers - 1);

            if (activeConsumers === 0) {
                stopHeartbeat();
            }
        });
    }

    return {
        lockToken,
        expiresAt,
        heartbeatInterval,
        status,
        conflict,
        nodeId,
        errorMessage,
        isLocked,
        isAcquiring,
        hasConflict,
        acquire,
        release,
        stopHeartbeat,
        reset: resetStudioLock,
        setConflict: setStudioLockConflict,
    };
}
