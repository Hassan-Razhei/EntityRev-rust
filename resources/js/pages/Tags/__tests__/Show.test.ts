// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    page: {
        props: {
            auth: { user: { id: 'user-1', role: 'super_admin', can: { curate_metadata: true, soft_delete: true } } },
        },
    },
    delete: vi.fn(),
    confirmAction: vi.fn(),
}));
vi.mock('@inertiajs/vue3', () => ({
    usePage: () => mocks.page,
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
    router: { delete: mocks.delete },
}));
vi.mock('../../../composables/confirmDialog', () => ({ confirmAction: mocks.confirmAction }));
import TagsShow from '../Show.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const tag = {
    id: 'tag-1',
    name: 'فقه',
    slug: 'fiqh',
    tag_type: 'general',
    serial_number: 5,
    books_count: 2,
    manuscripts_count: 1,
    audios_count: 3,
    videos_count: 4,
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(TagsShow, { props: { tag }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.delete.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});

describe('Tags/Show', () => {
    it('renders tag details and usage counts', () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('فقه');
        expect(wrapper.text()).toContain('general');
        expect(wrapper.text()).toContain('4');
        expect(wrapper.find('a[href="/tags/tag-1/edit"]').exists()).toBe(true);
    });

    it('confirms before deleting', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper
            .findAll('button')
            .find((button) => button.text().trim() === 'حذف')!
            .trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/tags/tag-1');
    });
});
