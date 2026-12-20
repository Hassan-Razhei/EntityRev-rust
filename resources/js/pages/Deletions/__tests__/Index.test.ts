// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
    router: { get: mocks.get },
}));
import DeletionsIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeDeletions = (overrides: Record<string, unknown> = {}) => ({
    data: [{ id: 'deletion-1', entity_type: 'book', entity_id: 'book-1', reason: 'مخالف', deleted_at: '2026-01-01T10:00:00Z', user: { name: 'أحمد' } }],
    links: [{ url: '/deletions?page=2', label: '2', active: false }], total: 2, ...overrides,
});
const mountPage = (deletions = makeDeletions()) => {
    const wrapper = mount(DeletionsIndex, { props: { deletions: deletions as never, filters: { search: '' } }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(wrapper); return wrapper;
};
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); mocks.get.mockReset(); document.body.innerHTML = ''; });

describe('Deletions/Index', () => {
    it('renders deletion rows, search and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('كتاب');
        expect(wrapper.text()).toContain('book-1');
        expect(wrapper.text()).toContain('أحمد');
        expect(wrapper.text()).toContain('مخالف');
        expect(wrapper.find('a[href="/deletions/deletion-1"]').exists()).toBe(true);

        await wrapper.find('input[type="search"]').setValue('مخالف');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith('/deletions', { search: 'مخالف' }, { preserveState: true, replace: true });
        expect(mountPage(makeDeletions({ data: [], links: [], total: 0 })).text()).toContain('لا توجد سجلات محذوفة مطابقة.');
    });
});
