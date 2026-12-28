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

import PublishersShow from '../Show.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const publisher = {
    id: 'publisher-1',
    serial_number: 4,
    name: 'دار المعرفة',
    slug: 'dar-al-marifah',
    country_code: 'SA',
    city: 'الرياض',
    website_url: 'https://example.com',
    establishment_year: 1950,
    logo_path: 'logos/logo.png',
    is_academic: true,
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(PublishersShow, {
        props: { publisher },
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

describe('Publishers/Show', () => {
    it('renders publisher details and external website link', () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('دار المعرفة');
        expect(wrapper.text()).toContain('الرياض');
        expect(wrapper.text()).toContain('1950');
        expect(wrapper.find('a[href="https://example.com"]').exists()).toBe(true);
        expect(wrapper.find('a[href="/publishers/publisher-1/edit"]').exists()).toBe(true);
    });

    it('confirms before deleting', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper
            .findAll('button')
            .find((button) => button.text().trim() === 'حذف')!
            .trigger('click');
        await flushPromises();
        expect(mocks.confirmAction).toHaveBeenCalledWith(
            expect.objectContaining({ message: 'هل تريد حذف دار النشر «دار المعرفة»؟' }),
        );
        expect(mocks.delete).toHaveBeenCalledWith('/publishers/publisher-1');
    });
});
