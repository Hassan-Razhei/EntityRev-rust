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
import BookersIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeBookers = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'booker-1',
            name: 'ابن خلدون',
            full_name: 'عبد الرحمن',
            booker_type: 'person',
            country: 'تونس',
            books_count: 2,
            manuscripts_count: 1,
            audios_count: 0,
            videos_count: 1,
        },
    ],
    links: [{ url: '/bookers?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (bookers = makeBookers()) => {
    const wrapper = mount(BookersIndex, {
        props: { bookers: bookers as never, filters: { q: '', booker_type: null } },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.get.mockReset();
    mocks.delete.mockReset();
    mocks.post.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});

describe('Bookers/Index', () => {
    it('renders rows, filters with exact query keys and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('ابن خلدون');
        expect(wrapper.text()).toContain('شخص');
        expect(wrapper.text()).toContain('4');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/bookers/booker-1');

        await wrapper.find('input[type="search"]').setValue('خلدون');
        await wrapper.find('select').setValue('organization');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith(
            '/bookers',
            { q: 'خلدون', booker_type: 'organization' },
            { preserveState: true, replace: true },
        );
        expect(mountPage(makeBookers({ data: [], links: [], total: 0 })).text()).toContain('لا يوجد مساهمون مطابقون.');
    });

    it('deletes a row after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const destroy = wrapper.findAll('button').find((button) => button.text() === 'حذف')!;
        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.delete).not.toHaveBeenCalled();
        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/bookers/booker-1');
    });
});
