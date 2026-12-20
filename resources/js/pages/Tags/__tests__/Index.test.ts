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
import TagsIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeTags = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'tag-1',
            name: 'فقه',
            slug: 'fiqh',
            tag_type: 'general',
            books_count: 2,
            manuscripts_count: 1,
            audios_count: 0,
            videos_count: 1,
        },
    ],
    links: [{ url: '/tags?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (tags = makeTags()) => {
    const wrapper = mount(TagsIndex, {
        props: { tags: tags as never, filters: { q: '', tag_type: null } },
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

describe('Tags/Index', () => {
    it('renders rows, filters and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('فقه');
        expect(wrapper.text()).toContain('general');
        expect(wrapper.text()).toContain('4');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/tags/tag-1');

        const inputs = wrapper.findAll('input[type="search"]');
        await inputs[0]!.setValue('فقه');
        await inputs[1]!.setValue('topic');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith(
            '/tags',
            { q: 'فقه', tag_type: 'topic' },
            { preserveState: true, replace: true },
        );
        expect(mountPage(makeTags({ data: [], links: [], total: 0 })).text()).toContain('لا توجد وسوم مطابقة.');
    });

    it('deletes after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper.findAll('button').find((button) => button.text() === 'حذف')!.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/tags/tag-1');
    });
});
