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
import ShelvesIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeShelves = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'shelf-1',
            name: 'رف التفسير',
            slug: 'tafsir-shelf',
            library_name: 'المكتبة الوطنية',
            hall_name: 'قاعة المخطوطات',
            shelf_number: 'S-04',
        },
    ],
    links: [{ url: '/shelves?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (shelves = makeShelves()) => {
    const wrapper = mount(ShelvesIndex, {
        props: { shelves: shelves as never, filters: { q: '' } },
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

describe('Shelves/Index', () => {
    it('renders rows, search and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('رف التفسير');
        expect(wrapper.text()).toContain('المكتبة الوطنية');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/shelves/shelf-1');

        await wrapper.find('input[type="search"]').setValue('تفسير');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith('/shelves', { q: 'تفسير' }, { preserveState: true, replace: true });
        expect(mountPage(makeShelves({ data: [], links: [], total: 0 })).text()).toContain('لا توجد رفوف مطابقة.');
    });

    it('deletes after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper.findAll('button').find((button) => button.text() === 'حذف')!.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/shelves/shelf-1');
    });
});
