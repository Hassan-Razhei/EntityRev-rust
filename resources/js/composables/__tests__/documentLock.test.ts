import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { resetDocumentLock, useDocumentLock } from '../documentLock';

const ENTITY_ID = '11111111-1111-4111-8111-111111111111';
const EXPIRES_AT = '2026-12-07T12:00:45+00:00';
const REFRESHED_EXPIRES_AT = '2026-12-07T12:01:15+00:00';

const lockPayload = (overrides: Record<string, unknown> = {}) => ({
    lock_token: 'document-token-1',
    expires_at: EXPIRES_AT,
    heartbeat_interval: 30,
    ...overrides,
});

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    resetDocumentLock();
});

afterEach(() => {
    resetDocumentLock();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('useDocumentLock', () => {
    it('acquires a document lease for an entity', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(lockPayload()));
        const lock = useDocumentLock();

        await lock.acquire('book', ENTITY_ID);

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/document-locks',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ entity_type: 'book', entity_id: ENTITY_ID }),
            }),
        );
        expect(lock.status.value).toBe('locked');
        expect(lock.lockToken.value).toBe('document-token-1');
        expect(lock.entityType.value).toBe('book');
        expect(lock.entityId.value).toBe(ENTITY_ID);
        expect(lock.isLocked.value).toBe(true);
    });

    it('requires the entity type and id', async () => {
        const lock = useDocumentLock();

        await lock.acquire('book', null);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(lock.status.value).toBe('error');
        expect(lock.errorMessage.value).toBe('نوع المستند ومعرّفه مطلوبان لحجز القفل.');
    });

    it('refreshes the lease from the heartbeat', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(lockPayload()));
        const lock = useDocumentLock();

        await lock.acquire('book', ENTITY_ID);

        fetchMock.mockResolvedValueOnce(jsonResponse(lockPayload({ expires_at: REFRESHED_EXPIRES_AT })));

        await vi.advanceTimersByTimeAsync(30_000);

        expect(fetchMock).toHaveBeenLastCalledWith(
            `/api/document-locks/book/${ENTITY_ID}/heartbeat`,
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ lock_token: 'document-token-1' }),
            }),
        );
        expect(lock.expiresAt.value).toBe(REFRESHED_EXPIRES_AT);
        expect(lock.status.value).toBe('locked');
    });

    it('releases the lease and stops the heartbeat', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(lockPayload()));
        const lock = useDocumentLock();

        await lock.acquire('book', ENTITY_ID);

        fetchMock.mockResolvedValueOnce(jsonResponse(null, true, 204));

        await expect(lock.release()).resolves.toBe(true);

        expect(fetchMock).toHaveBeenLastCalledWith(
            `/api/document-locks/book/${ENTITY_ID}`,
            expect.objectContaining({
                method: 'DELETE',
                body: JSON.stringify({ lock_token: 'document-token-1' }),
            }),
        );
        expect(lock.status.value).toBe('idle');
        expect(lock.entityType.value).toBeNull();
        expect(lock.entityId.value).toBeNull();
        expect(lock.lockToken.value).toBeNull();

        await vi.advanceTimersByTimeAsync(60_000);

        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('releases with a keepalive fetch during teardown', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(lockPayload()));
        const lock = useDocumentLock();

        await lock.acquire('book', ENTITY_ID);

        fetchMock.mockResolvedValueOnce({ ok: true, status: 204, json: async () => null } as unknown as Response);

        await expect(lock.release({ keepalive: true })).resolves.toBe(true);

        expect(fetchMock).toHaveBeenLastCalledWith(
            `/api/document-locks/book/${ENTITY_ID}`,
            expect.objectContaining({
                method: 'DELETE',
                keepalive: true,
                credentials: 'same-origin',
                body: JSON.stringify({ lock_token: 'document-token-1' }),
            }),
        );
    });

    it('records a conflict on a 423 response', async () => {
        const conflict = { message: 'القفل محجوز', locked_by: 'other-user', expires_at: EXPIRES_AT };
        fetchMock.mockResolvedValueOnce(jsonResponse(conflict, false, 423));
        const lock = useDocumentLock();

        await lock.acquire('book', ENTITY_ID);

        expect(lock.status.value).toBe('conflict');
        expect(lock.conflict.value).toEqual(conflict);
        expect(lock.lockToken.value).toBeNull();
        expect(lock.isLocked.value).toBe(false);
    });

    it('surfaces a generic acquire failure', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'تعذر الاتصال' }, false, 500));
        const lock = useDocumentLock();

        await lock.acquire('book', ENTITY_ID);

        expect(lock.status.value).toBe('error');
        expect(lock.errorMessage.value).toBe('تعذر الاتصال');
    });

    it('stops the heartbeat when a renewal conflicts', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(lockPayload()));
        const lock = useDocumentLock();

        await lock.acquire('book', ENTITY_ID);

        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'القفل محجوز' }, false, 423));

        await vi.advanceTimersByTimeAsync(30_000);

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(lock.status.value).toBe('conflict');

        await vi.advanceTimersByTimeAsync(60_000);

        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('drops a lease granted after the document changed', async () => {
        let resolveAcquire: (value: Response) => void = () => {};
        fetchMock.mockReturnValueOnce(
            new Promise<Response>((resolve) => {
                resolveAcquire = resolve;
            }),
        );

        const lock = useDocumentLock();
        const acquirePromise = lock.acquire('book', ENTITY_ID);

        resetDocumentLock();
        fetchMock.mockResolvedValueOnce(jsonResponse(null, true, 204));
        resolveAcquire(jsonResponse(lockPayload()));

        await acquirePromise;

        expect(lock.status.value).toBe('idle');
        expect(lock.lockToken.value).toBeNull();
    });
});
