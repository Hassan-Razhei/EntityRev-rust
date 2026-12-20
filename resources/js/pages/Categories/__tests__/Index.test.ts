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
import CategoriesIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeCategories = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'category-1',
            name: 'التفسير',
            slug: 'tafsir',
            icon: '📚',
            color: null,
            depth: 1,
            order_index: 2,
            parent: { name: 'العلوم' },
        },
    ],
    links: [{ url: '/categories?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (categories = makeCategories()) => {
    const wrapper = mount(CategoriesIndex, {
        props: { categories: categories as never, filters: { q: '' } },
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

describe('Categories/Index', () => {
    it('renders parent, search and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('التفسير');
        expect(wrapper.text()).toContain('العلوم');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/categories/category-1');

        await wrapper.find('input[type="search"]').setValue('تفسير');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith('/categories', { q: 'تفسير' }, { preserveState: true, replace: true });
        expect(mountPage(makeCategories({ data: [], links: [], total: 0 })).text()).toContain('لا توجد تصنيفات مطابقة.');
    });

    it('deletes after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper.findAll('button').find((button) => button.text() === 'حذف')!.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/categories/category-1');
    });
});
