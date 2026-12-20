// ─── Document lock ────────────────────────────────────────────────────────
// Full-document edit lease, shared by every component of the studio through
// module-level state. Mirrors the node lock but scoped to an entity row.

import { computed, ref, type ComputedRef, type Ref } from 'vue';

import { requestJson, StudioApiError, xsrfToken } from './studioApi';
import { STUDIO_LOCK_HEARTBEAT_SECONDS } from './studioContracts';
import type { DocumentLockPayload } from './studioContracts';
import { STUDIO_LOCK_RELEASE_TIMEOUT_MS } from './studioLock';

export type DocumentLockStatus = 'idle' | 'acquiring' | 'locked' | 'conflict' | 'error';

export interface DocumentLock {
    lockToken: Ref<string | null>;
    expiresAt: Ref<string | null>;
    heartbeatInterval: Ref<number>;
    status: Ref<DocumentLockStatus>;
    conflict: Ref<Record<string, unknown> | null>;
    entityId: Ref<string | null>;
    entityType: Ref<string | null>;
    errorMessage: Ref<string | null>;
    isLocked: ComputedRef<boolean>;
    isAcquiring: ComputedRef<boolean>;
    hasConflict: ComputedRef<boolean>;
    acquire: (type?: string | null, id?: string | null) => Promise<void>;
    release: (options?: { keepalive?: boolean }) => Promise<boolean>;
    stopHeartbeat: () => void;
    reset: () => void;
}

const lockToken = ref<string | null>(null);
const expiresAt = ref<string | null>(null);
const heartbeatInterval = ref<number>(STUDIO_LOCK_HEARTBEAT_SECONDS);
const status = ref<DocumentLockStatus>('idle');
const conflict = ref<Record<string, unknown> | null>(null);
const entityId = ref<string | null>(null);
const entityType = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

const isLocked = computed(() => status.value === 'locked' && Boolean(lockToken.value));
const isAcquiring = computed(() => status.value === 'acquiring');
const hasConflict = computed(() => status.value === 'conflict');

let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let heartbeatInFlight = false;
let heartbeatEpoch = 0;
let generation = 0;

export function stopHeartbeat(): void {
    heartbeatEpoch += 1;

    if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }

    heartbeatInFlight = false;
}

async function withReleaseTimeout<T>(run: (signal?: AbortSignal) => Promise<T>): Promise<T> {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    try {
        return await Promise.race([
            run(controller?.signal),
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => {
                    controller?.abort();
                    reject(new Error('تعذر تحرير قفل المستند.'));
                }, STUDIO_LOCK_RELEASE_TIMEOUT_MS);
            }),
        ]);
    } finally {
        if (timer !== null) {
            clearTimeout(timer);
        }
    }
}

function clearState(): void {
    lockToken.value = null;
    expiresAt.value = null;
    conflict.value = null;
    errorMessage.value = null;
}

export function resetDocumentLock(): void {
    generation += 1;
    stopHeartbeat();
    clearState();
    status.value = 'idle';
    entityId.value = null;
    entityType.value = null;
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

function conflictFromPayload(payload: unknown): Record<string, unknown> | null {
    return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
}

function documentLockUrl(type: string, id: string): string {
    return `/api/document-locks/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
}

function startHeartbeat(seconds: number | string | null | undefined, currentGeneration: number): void {
    stopHeartbeat();

    const safeSeconds =
        Number.isFinite(Number(seconds)) && Number(seconds) > 0 ? Number(seconds) : STUDIO_LOCK_HEARTBEAT_SECONDS;

    heartbeatInterval.value = safeSeconds;
    const currentEpoch = heartbeatEpoch;

    heartbeatTimer = setInterval(async () => {
        if (
            currentGeneration !== generation ||
            currentEpoch !== heartbeatEpoch ||
            status.value !== 'locked' ||
            heartbeatInFlight
        ) {
            return;
        }

        heartbeatInFlight = true;

        try {
            const type = entityType.value;
            const id = entityId.value;

            if (!type || !id) {
                return;
            }

            const data = await requestJson<DocumentLockPayload>(`${documentLockUrl(type, id)}/heartbeat`, {
                method: 'POST',
                body: { lock_token: lockToken.value },
            });

            if (currentGeneration !== generation || currentEpoch !== heartbeatEpoch) {
                return;
            }

            lockToken.value = data?.lock_token ?? lockToken.value;
            expiresAt.value = data?.expires_at ?? expiresAt.value;
            const nextInterval = Number(data?.heartbeat_interval);

            if (Number.isFinite(nextInterval) && nextInterval > 0 && nextInterval !== heartbeatInterval.value) {
                startHeartbeat(nextInterval, currentGeneration);
            }
        } catch (error) {
            if (currentGeneration !== generation || currentEpoch !== heartbeatEpoch) {
                return;
            }

            if (errorStatus(error) === 423) {
                conflict.value = conflictFromPayload(errorPayload(error));
                status.value = 'conflict';
            } else {
                errorMessage.value = errorPayloadMessage(error) ?? 'تعذر تجديد قفل المستند.';
                status.value = 'error';
            }

            stopHeartbeat();
        } finally {
            if (currentGeneration === generation && currentEpoch === heartbeatEpoch) {
                heartbeatInFlight = false;
            }
        }
    }, safeSeconds * 1000);
}

function errorPayloadMessage(error: unknown): string | null {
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

    return null;
}

function releaseToken(type: string, id: string, token: string | null | undefined): void {
    if (!token || !type || !id) {
        return;
    }

    void withReleaseTimeout((signal) =>
        requestJson(documentLockUrl(type, id), {
            method: 'DELETE',
            body: { lock_token: token },
            signal,
        }),
    ).catch(() => {
        // The lock expires on the server even if this best-effort release fails.
    });
}

async function acquire(type?: string | null, id?: string | null): Promise<void> {
    if (!type || !id) {
        errorMessage.value = 'نوع المستند ومعرّفه مطلوبان لحجز القفل.';
        status.value = 'error';

        return;
    }

    const currentGeneration = ++generation;

    stopHeartbeat();
    clearState();

    entityType.value = type;
    entityId.value = id;
    status.value = 'acquiring';

    try {
        const data = await requestJson<DocumentLockPayload>('/api/document-locks', {
            method: 'POST',
            body: { entity_type: type, entity_id: id },
        });

        if (currentGeneration !== generation) {
            // The user navigated away while the request was in flight; drop
            // the freshly granted lease instead of blocking the document.
            releaseToken(type, id, data?.lock_token);

            return;
        }

        lockToken.value = data?.lock_token ?? null;
        expiresAt.value = data?.expires_at ?? null;
        status.value = lockToken.value ? 'locked' : 'error';

        if (lockToken.value) {
            startHeartbeat(data?.heartbeat_interval, currentGeneration);
        }
    } catch (error) {
        if (currentGeneration !== generation) {
            return;
        }

        if (errorStatus(error) === 423) {
            conflict.value = conflictFromPayload(errorPayload(error));
            status.value = 'conflict';
        } else {
            errorMessage.value = errorPayloadMessage(error) ?? 'تعذر حجز قفل المستند.';
            status.value = 'error';
        }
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

async function release({ keepalive = false }: { keepalive?: boolean } = {}): Promise<boolean> {
    const token = lockToken.value;
    const type = entityType.value;
    const id = entityId.value;
    const currentGeneration = ++generation;

    stopHeartbeat();
    clearState();
    status.value = 'idle';
    entityType.value = null;
    entityId.value = null;

    if (!token || !type || !id) {
        return true;
    }

    try {
        if (keepalive && typeof fetch === 'function') {
            const response = await fetch(documentLockUrl(type, id), {
                method: 'DELETE',
                credentials: 'same-origin',
                keepalive: true,
                headers: keepaliveHeaders(),
                body: JSON.stringify({ lock_token: token }),
            });

            if (response.ok || response.status === 404) {
                return true;
            }

            const payload = await response.json().catch(() => null);
            const error = new Error(
                (payload as { message?: string } | null)?.message ?? 'تعذر تحرير قفل المستند.',
            ) as Error & { response?: ErrorResponse };

            error.response = { status: response.status, data: payload ?? {} };

            throw error;
        }

        await withReleaseTimeout((signal) =>
            requestJson(documentLockUrl(type, id), {
                method: 'DELETE',
                body: { lock_token: token },
                signal,
            }),
        );

        return true;
    } catch (error) {
        if (currentGeneration === generation) {
            errorMessage.value = errorPayloadMessage(error) ?? 'تعذر تحرير قفل المستند.';
        }

        return false;
    }
}

export function useDocumentLock(): DocumentLock {
    return {
        lockToken,
        expiresAt,
        heartbeatInterval,
        status,
        conflict,
        entityId,
        entityType,
        errorMessage,
        isLocked,
        isAcquiring,
        hasConflict,
        acquire,
        release,
        stopHeartbeat,
        reset: resetDocumentLock,
    };
}
