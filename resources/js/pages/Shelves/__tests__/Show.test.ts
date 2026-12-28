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
import ShelvesShow from '../Show.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const shelf = {
    id: 'shelf-1',
    name: 'رف التفسير',
    slug: 'tafsir-shelf',
    library_name: 'المكتبة الوطنية',
    hall_name: 'قاعة المخطوطات',
    cabinet_number: 'C-12',
    shelf_number: 'S-04',
    description: 'وصف الرف',
    versions: [
        {
            id: 'version-1',
            title: 'نسخة مطبوعة',
            edition_number: 2,
            publisher: { id: 'publisher-1', name: 'دار المعرفة' },
        },
    ],
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(ShelvesShow, { props: { shelf }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.delete.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});

describe('Shelves/Show', () => {
    it('renders shelf details and stored versions', () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('رف التفسير');
        expect(wrapper.text()).toContain('المكتبة الوطنية');
        expect(wrapper.text()).toContain('نسخة مطبوعة');
        expect(wrapper.text()).toContain('دار المعرفة');
        expect(wrapper.find('a[href="/shelves/shelf-1/edit"]').exists()).toBe(true);
    });

    it('confirms before deleting', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper
            .findAll('button')
            .find((button) => button.text().trim() === 'حذف')!
            .trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/shelves/shelf-1');
    });
});
