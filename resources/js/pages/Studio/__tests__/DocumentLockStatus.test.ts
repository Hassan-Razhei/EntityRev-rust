// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useDocumentLock } from '../../../composables/documentLock';
import DocumentLockStatus from '../DocumentLockStatus.vue';

const ENTITY_ID = '11111111-1111-4111-8111-111111111111';
const EXPIRES_AT = '2026-12-12T10:00:00+00:00';

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;

const lock = () => useDocumentLock();

const setLock = (state: {
    status?: string;
    conflict?: Record<string, unknown> | null;
    expiresAt?: string | null;
    errorMessage?: string | null;
    entityType?: string | null;
    entityId?: string | null;
}) => {
    const current = lock();

    current.status.value = (state.status ?? 'idle') as never;
    current.conflict.value = (state.conflict ?? null) as never;
    current.expiresAt.value = state.expiresAt ?? null;
    current.errorMessage.value = state.errorMessage ?? null;
    current.entityType.value = state.entityType ?? null;
    current.entityId.value = state.entityId ?? null;
};

beforeEach(() => {
    lock().reset();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    lock().reset();
    vi.unstubAllGlobals();
});

describe('DocumentLockStatus', () => {
    it('renders the active document lock state', () => {
        setLock({
            status: 'locked',
            expiresAt: EXPIRES_AT,
            entityType: 'book',
            entityId: ENTITY_ID,
        });

        const wrapper = mount(DocumentLockStatus);

        expect(wrapper.text()).toContain('قفل المستند نشط');
        expect(wrapper.find('span[title]').attributes('title')).toBe(EXPIRES_AT);
    });

    it('renders a conflict and retries acquisition for the same document', async () => {
        fetchMock.mockResolvedValueOnce(
            jsonResponse({ lock_token: 'token-1', expires_at: EXPIRES_AT, heartbeat_interval: 30 }),
        );
        setLock({
            status: 'conflict',
            conflict: { locked_by: 'other-user', expires_at: EXPIRES_AT },
            entityType: 'book',
            entityId: ENTITY_ID,
        });

        const wrapper = mount(DocumentLockStatus);

        expect(wrapper.text()).toContain('المستند محجوز لمستخدم آخر');
        expect(wrapper.text()).toContain('other-user');

        await wrapper.find('button').trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/document-locks',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ entity_type: 'book', entity_id: ENTITY_ID }),
            }),
        );
    });

    it('renders an error with its message', () => {
        setLock({
            status: 'error',
            errorMessage: 'تعذر الاتصال',
            entityType: 'book',
            entityId: ENTITY_ID,
        });

        const wrapper = mount(DocumentLockStatus);

        expect(wrapper.text()).toContain('تعذر حجز قفل المستند');
        expect(wrapper.text()).toContain('تعذر الاتصال');
    });
});
