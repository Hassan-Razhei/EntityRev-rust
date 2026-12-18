// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useStudioLock } from '../../../composables/studioLock';
import StudioLockStatus from '../StudioLockStatus.vue';

const NODE_ID = '11111111-1111-4111-8111-111111111111';
const EXPIRES_AT = '2026-12-12T10:00:00+00:00';

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;

const lock = () => useStudioLock();

const setLock = (state: {
    status?: string;
    conflict?: Record<string, unknown> | null;
    expiresAt?: string | null;
    errorMessage?: string | null;
    nodeId?: string | null;
}) => {
    const current = lock();

    current.status.value = (state.status ?? 'idle') as never;
    current.conflict.value = (state.conflict ?? null) as never;
    current.expiresAt.value = state.expiresAt ?? null;
    current.errorMessage.value = state.errorMessage ?? null;
    current.nodeId.value = state.nodeId ?? null;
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

describe('StudioLockStatus', () => {
    it('renders the locked state', () => {
        setLock({ status: 'locked', expiresAt: EXPIRES_AT, nodeId: NODE_ID });

        const wrapper = mount(StudioLockStatus);

        expect(wrapper.text()).toContain('القفل نشط');
        expect(wrapper.find('span[title]').attributes('title')).toBe(EXPIRES_AT);
    });

    it('renders a conflict and retries acquisition', async () => {
        fetchMock.mockResolvedValueOnce(
            jsonResponse({ lock_token: 'token-1', expires_at: EXPIRES_AT, heartbeat_interval: 30 }),
        );
        setLock({
            status: 'conflict',
            conflict: { locked_by: 'other-user', expires_at: EXPIRES_AT },
            nodeId: NODE_ID,
        });

        const wrapper = mount(StudioLockStatus);

        expect(wrapper.text()).toContain('القفل محجوز لمستخدم آخر');
        expect(wrapper.text()).toContain('other-user');

        await wrapper.find('button').trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/studio/locks',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ node_id: NODE_ID }),
            }),
        );
    });

    it('renders an error with its message and hides retry without a node', () => {
        setLock({ status: 'error', errorMessage: 'تعذر الاتصال', nodeId: null });

        const wrapper = mount(StudioLockStatus);

        expect(wrapper.text()).toContain('تعذر حجز القفل');
        expect(wrapper.text()).toContain('تعذر الاتصال');
        expect(wrapper.find('button').exists()).toBe(false);
    });

    it('stays hidden while the lock is idle', () => {
        const wrapper = mount(StudioLockStatus);

        expect(wrapper.text()).toBe('');
    });
});
