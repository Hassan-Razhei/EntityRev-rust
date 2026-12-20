// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    delete: vi.fn(),
    post: vi.fn(),
    confirmAction: vi.fn(),
    page: { props: { auth: { user: { can: { soft_delete: true } } } } },
}));

vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
    usePage: () => mocks.page,
    router: { get: mocks.get, delete: mocks.delete, post: mocks.post },
}));
vi.mock('../../../composables/confirmDialog', () => ({ confirmAction: mocks.confirmAction }));
import CollectionsIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeCollections = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'collection-1',
            name: 'مختارات التراث',
            slug: 'mukhtarat',
            is_public: true,
            items_count: 3,
            user: { id: 'user-1', name: 'أحمد' },
        },
    ],
    links: [{ url: '/collections?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (collections = makeCollections()) => {
    const wrapper = mount(CollectionsIndex, {
        props: { collections: collections as never, filters: { q: '' } },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.get.mockReset();
    mocks.delete.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});

describe('Collections/Index', () => {
    it('renders rows, search and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('مختارات التراث');
        expect(wrapper.text()).toContain('أحمد');
        expect(wrapper.text()).toContain('3');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/collections/collection-1');

        await wrapper.find('input[type="search"]').setValue('تراث');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith('/collections', { q: 'تراث' }, { preserveState: true, replace: true });
        expect(mountPage(makeCollections({ data: [], links: [], total: 0 })).text()).toContain('لا توجد مجموعات مطابقة.');
    });

    it('deletes after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper.findAll('button').find((button) => button.text() === 'حذف')!.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/collections/collection-1');
    });
});
