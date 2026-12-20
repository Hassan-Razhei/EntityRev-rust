// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    routerPost: vi.fn(),
    confirmAction: vi.fn(),
}));

vi.mock('@inertiajs/vue3', () => ({
    router: { post: mocks.routerPost },
}));

vi.mock('../../../../composables/confirmDialog', () => ({
    confirmAction: mocks.confirmAction,
}));

import SystemView from '../SystemView.vue';

const AssetTableStub = defineComponent({
    name: 'AssetTable',
    props: ['config', 'asset', 'filters', 'stats', 'statusMeta', 'assetStatuses'],
    setup(props, { slots }) {
        return () => {
            const rows = Array.isArray(props.asset) ? props.asset : [];

            return h(
                'div',
                { 'data-test': 'asset-table' },
                rows.map((row: Record<string, unknown>) =>
                    h('div', { key: String(row.id), 'data-row': String(row.id) }, [
                        slots['cell-days']?.({ row }),
                        slots['cell-actions']?.({ row }),
                    ]),
                ),
            );
        };
    },
});

const filters = { page: 1, per_page: 25, status: null, search: null, sort: null, direction: null, category: null };
const wrappers: Array<{ unmount: () => void }> = [];

const mountView = (
    deletions = [
        {
            id: 'del-1',
            title: 'كتاب محذوف',
            type_label: 'كتاب',
            deleted_at_human: 'اليوم',
            days_remaining: '20 يوماً',
            restore_url: '/deletions/del-1/restore',
        },
    ],
) => {
    const wrapper = mount(SystemView, {
        props: {
            systemType: 'deletions',
            stats: {},
            recentUsers: [],
            deletions,
            recentActivities: [],
            filters,
        } as never,
        global: { stubs: { AssetTable: AssetTableStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.routerPost.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});

describe('AdminDashboard SystemView restore confirmation', () => {
    it('restores a deleted row only after the shared confirmation resolves true', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const wrapper = mountView();
        const restore = wrapper.findAll('button').find((button) => button.text().trim() === 'استعادة')!;

        await restore.trigger('click');
        await flushPromises();

        expect(mocks.confirmAction).toHaveBeenCalledWith({
            title: 'تأكيد الاستعادة',
            message: 'استعادة «كتاب محذوف» من سلة المحذوفات؟',
            confirmLabel: 'استعادة',
            cancelLabel: 'إلغاء',
        });
        expect(mocks.routerPost).not.toHaveBeenCalled();

        await restore.trigger('click');
        await flushPromises();
        expect(mocks.routerPost).toHaveBeenCalledWith('/deletions/del-1/restore');
    });

    it('ignores restore URLs that are not internal paths', async () => {
        const wrapper = mountView([
            {
                id: 'del-2',
                title: 'عنصر خارجي',
                type_label: 'كتاب',
                deleted_at_human: 'اليوم',
                days_remaining: '20 يوماً',
                restore_url: 'https://example.test/restore',
            },
        ] as never);

        await wrapper
            .findAll('button')
            .find((button) => button.text().trim() === 'استعادة')!
            .trigger('click');
        await flushPromises();

        expect(mocks.confirmAction).not.toHaveBeenCalled();
        expect(mocks.routerPost).not.toHaveBeenCalled();
    });
});
