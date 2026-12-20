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
import SeriesIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeSeries = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'series-1',
            title: 'سلسلة التراث',
            slug: 'turath',
            author: { full_name: 'ابن سينا' },
            order_column: 3,
            items_count: 5,
        },
    ],
    links: [{ url: '/series?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (series = makeSeries()) => {
    const wrapper = mount(SeriesIndex, {
        props: { series: series as never, filters: { q: '' } },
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

describe('Series/Index', () => {
    it('renders rows, search and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('سلسلة التراث');
        expect(wrapper.text()).toContain('ابن سينا');
        expect(wrapper.text()).toContain('5');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/series/series-1');

        await wrapper.find('input[type="search"]').setValue('تراث');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith('/series', { q: 'تراث' }, { preserveState: true, replace: true });
        expect(mountPage(makeSeries({ data: [], links: [], total: 0 })).text()).toContain('لا توجد سلاسل مطابقة.');
    });

    it('deletes after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper.findAll('button').find((button) => button.text() === 'حذف')!.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/series/series-1');
    });
});
