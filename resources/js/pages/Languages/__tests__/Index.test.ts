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
import LanguagesIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeLanguages = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'language-1',
            code: 'ar',
            name_arabic: 'العربية',
            name_native: 'العربية',
            direction: 'rtl',
            is_active: true,
        },
    ],
    links: [{ url: '/languages?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (languages = makeLanguages()) => {
    const wrapper = mount(LanguagesIndex, {
        props: { languages: languages as never, filters: { q: '', direction: null } },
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

describe('Languages/Index', () => {
    it('renders rows, filters and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('ar');
        expect(wrapper.text()).toContain('العربية');
        expect(wrapper.text()).toContain('مفعّلة');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/languages/language-1');

        await wrapper.find('input[type="search"]').setValue('عربي');
        await wrapper.find('select').setValue('ltr');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith(
            '/languages',
            { q: 'عربي', direction: 'ltr' },
            { preserveState: true, replace: true },
        );
        expect(mountPage(makeLanguages({ data: [], links: [], total: 0 })).text()).toContain('لا توجد لغات مطابقة.');
    });

    it('deletes a language after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper.findAll('button').find((button) => button.text() === 'حذف')!.trigger('click');
        await flushPromises();
        expect(mocks.confirmAction).toHaveBeenCalledWith(expect.objectContaining({ message: 'هل تريد حذف هذه اللغة؟' }));
        expect(mocks.delete).toHaveBeenCalledWith('/languages/language-1');
    });
});
