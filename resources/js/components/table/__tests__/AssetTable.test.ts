// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mock = vi.hoisted(() => ({
    routerGet: vi.fn(),
    routerPost: vi.fn(),
    routerReload: vi.fn(),
    page: {
        url: '/admin/dashboard?page=1#books',
        props: {
            auth: {
                user: {
                    can: { curate_metadata: true } as Record<string, boolean>,
                },
            },
        },
    },
}));

vi.mock('@inertiajs/vue3', async () => {
    const { defineComponent, h } = await import('vue');

    const Link = defineComponent({
        name: 'Link',
        props: { href: { type: String, required: true } },
        setup(props, { slots, attrs }) {
            return () => h('a', { ...attrs, href: props.href }, slots.default?.());
        },
    });

    return {
        Link,
        usePage: () => mock.page,
        router: {
            get: mock.routerGet,
            post: mock.routerPost,
            reload: mock.routerReload,
        },
    };
});

import AssetTable from '../AssetTable.vue';

const META = { total: 1, per_page: 25, current_page: 1, last_page: 1, from: 1, to: 1 };
const FILTERS = { page: 1, per_page: 25, status: null, search: null, sort: null, direction: null, category: null };
const ROW = { id: 'book-1', title: 'كتاب البداية' };

const config = {
    key: 'books',
    title: 'الكتب',
    columns: [
        { key: 'title', label: 'العنوان', field: 'title', required: true },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    rowActions: [
        {
            key: 'attach',
            label: 'ضم إلى مجموعة أو سلسلة',
            icon: '📦',
            ability: 'curate_metadata',
        },
    ],
    attachEntityType: 'book',
    attachTargets: {
        collections: [{ id: 'collection-1', name: 'المجموعة الأولى' }],
        series: [{ id: 'series-1', name: 'السلسلة الأولى' }],
    },
};

const wrappers: Array<{ unmount: () => void }> = [];

beforeEach(() => {
    mock.routerGet.mockClear();
    mock.routerPost.mockClear();
    mock.routerReload.mockClear();
    mock.page.props.auth.user.can = { curate_metadata: true };
});

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

function mountTable() {
    const wrapper = mount(AssetTable, {
        props: {
            config,
            asset: { data: [ROW], meta: META },
            filters: FILTERS,
            stats: {},
            statusMeta: {},
            assetStatuses: { books: ['published'], manuscripts: [], audios: [], videos: [] },
        } as never,
    });
    wrappers.push(wrapper);

    return wrapper;
}

describe('AssetTable attach row action', () => {
    it('hides the attach button when the ability is denied', async () => {
        mock.page.props.auth.user.can = { curate_metadata: false };
        const wrapper = mountTable();
        await nextTick();

        expect(wrapper.find('[data-action="attach"]').exists()).toBe(false);
    });

    it('opens the attach modal for the clicked row with real destination options', async () => {
        const wrapper = mountTable();
        await nextTick();

        const button = wrapper.find('[data-action="attach"]');
        expect(button.exists()).toBe(true);
        await button.trigger('click');
        await nextTick();

        const dialog = wrapper.find('[role="dialog"]');
        expect(dialog.exists()).toBe(true);
        expect(dialog.text()).toContain('كتاب البداية');
        expect(dialog.find('#attach-target-id').text()).toContain('المجموعة الأولى');
    });

    it('reloads the table after a successful attach and closes the modal', async () => {
        document.cookie = 'XSRF-TOKEN=csrf%20token';
        const fetchMock = vi.fn().mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                success: true,
                collection_id: 'collection-1',
                entity_id: 'book-1',
                message: 'تمت إضافة العنصر إلى المجموعة بنجاح',
            }),
        } as unknown as Response);
        vi.stubGlobal('fetch', fetchMock);

        const wrapper = mountTable();
        await nextTick();
        await wrapper.find('[data-action="attach"]').trigger('click');
        await nextTick();

        await wrapper.find('#attach-target-id').setValue('collection-1');
        const submit = wrapper.findAll('button').find((button) => button.text().includes('تأكيد الضم'));
        expect(submit).toBeTruthy();
        await submit!.trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/collections/collection-1/entities',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ entity_type: 'book', entity_id: 'book-1' }),
            }),
        );
        expect(mock.routerReload).toHaveBeenCalledTimes(1);
        expect(mock.routerReload).toHaveBeenCalledWith();
        expect(wrapper.find('[role="status"]').text()).toContain('تمت إضافة العنصر إلى المجموعة بنجاح');

        await wrapper.find('button[aria-label="إغلاق"]').trigger('click');
        await nextTick();
        expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    });
});
