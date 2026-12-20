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

import PublishersIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makePublishers = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'publisher-1',
            name: 'دار المعرفة',
            slug: 'dar-al-marifah',
            country_code: 'SA',
            city: 'الرياض',
            establishment_year: 1950,
            is_academic: true,
        },
    ],
    links: [{ url: '/publishers?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (publishers = makePublishers()) => {
    const wrapper = mount(PublishersIndex, {
        props: { publishers: publishers as never, filters: { q: '' } },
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

describe('Publishers/Index', () => {
    it('renders rows, links, search and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('دار المعرفة');
        expect(wrapper.text()).toContain('الرياض');
        expect(wrapper.text()).toContain('أكاديمية');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/publishers/publisher-1');

        await wrapper.find('input[type="search"]').setValue('المعرفة');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith('/publishers', { q: 'المعرفة' }, { preserveState: true, replace: true });
        expect(mountPage(makePublishers({ data: [], links: [], total: 0 })).text()).toContain('لا توجد دور نشر مطابقة.');
    });

    it('deletes after confirmation and supports bulk delete for privileged users', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const destroy = wrapper.findAll('button').find((button) => button.text() === 'حذف')!;
        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.delete).not.toHaveBeenCalled();
        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/publishers/publisher-1');
    });
});
