// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
    router: { get: mocks.get },
}));
import ActivitiesIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeActivities = (overrides: Record<string, unknown> = {}) => ({
    data: [{ id: 'activity-1', activity_type: 'created', description: 'أضاف كتاباً', entity_type: 'book', entity_id: 'book-1', created_at: '2026-01-01T10:00:00Z', user: { name: 'أحمد' } }],
    links: [{ url: '/activities?page=2', label: '2', active: false }], total: 2, ...overrides,
});
const mountPage = (activities = makeActivities()) => {
    const wrapper = mount(ActivitiesIndex, { props: { activities: activities as never, filters: { search: '', activity_type: null } }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(wrapper); return wrapper;
};
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); mocks.get.mockReset(); document.body.innerHTML = ''; });

describe('Activities/Index', () => {
    it('renders entries, filters with search key and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('أحمد');
        expect(wrapper.text()).toContain('أضاف كتاباً');
        expect(wrapper.text()).toContain('created');
        expect(wrapper.find('a[href="/activities/activity-1"]').exists()).toBe(true);

        const inputs = wrapper.findAll('input[type="search"]');
        await inputs[0]!.setValue('كتاب');
        await inputs[1]!.setValue('created');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith('/activities', { search: 'كتاب', activity_type: 'created' }, { preserveState: true, replace: true });
        expect(mountPage(makeActivities({ data: [], links: [], total: 0 })).text()).toContain('لا توجد نشاطات مطابقة.');
    });
});
