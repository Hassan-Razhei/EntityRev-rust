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
import LanguagesShow from '../Show.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const language = {
    id: 'language-1',
    code: 'ar',
    name_arabic: 'العربية',
    name_native: 'العربية',
    direction: 'rtl' as const,
    is_active: true,
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(LanguagesShow, {
        props: {
            language,
            usage: { books: 10, manuscripts: 4, audios: 2, videos: 1 },
        },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.delete.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});

describe('Languages/Show', () => {
    it('renders language details and archive usage counts', () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('العربية');
        expect(wrapper.text()).toContain('مفعّلة');
        expect(wrapper.text()).toContain('10');
        expect(wrapper.text()).toContain('4');
        expect(wrapper.find('a[href="/languages/language-1/edit"]').exists()).toBe(true);
    });

    it('confirms before deleting', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const destroy = wrapper.findAll('button').find((button) => button.text().trim() === 'حذف')!;
        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.delete).not.toHaveBeenCalled();
        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/languages/language-1');
    });
});
