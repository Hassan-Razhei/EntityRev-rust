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
import BookersShow from '../Show.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const booker = {
    id: 'booker-1',
    name: 'ابن خلدون',
    full_name: 'عبد الرحمن بن خلدون',
    slug: 'ibn-khaldun',
    canonical_urn: 'urn:entityrev:booker:1',
    booker_type: 'person',
    death_hijri_year: 808,
    country: 'تونس',
    bio: 'مؤرخ',
    serial_number: 9,
    books_count: 3,
    manuscripts_count: 2,
    audios_count: 1,
    videos_count: 0,
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(BookersShow, { props: { booker }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.delete.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});

describe('Bookers/Show', () => {
    it('renders contributor details, type label and counts', () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('ابن خلدون');
        expect(wrapper.text()).toContain('عبد الرحمن بن خلدون');
        expect(wrapper.text()).toContain('شخص');
        expect(wrapper.text()).toContain('تونس');
        expect(wrapper.text()).toContain('مؤرخ');
        expect(wrapper.find('a[href="/bookers/booker-1/edit"]').exists()).toBe(true);
    });

    it('deletes after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper
            .findAll('button')
            .find((button) => button.text().trim() === 'حذف')!
            .trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/bookers/booker-1');
    });
});
