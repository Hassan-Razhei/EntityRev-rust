// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
}));
import ActivitiesShow from '../Show.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const activity = {
    id: 'activity-1', activity_type: 'updated', description: 'تحديث كتاب', entity_type: 'book', entity_id: 'book-1',
    batch_uuid: 'batch-1', changes: { title: ['old', 'new'] }, ip_address: '127.0.0.1', user_agent: 'Agent',
    created_at: '2026-01-01T10:00:00Z', user: { name: 'أحمد' },
};
const wrappers: Array<{ unmount: () => void }> = [];
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); document.body.innerHTML = ''; });

describe('Activities/Show', () => {
    it('renders activity details and JSON changes', () => {
        const wrapper = mount(ActivitiesShow, { props: { activity }, global: { stubs: { AppLayout: AppLayoutStub } } });
        wrappers.push(wrapper);
        expect(wrapper.text()).toContain('أحمد');
        expect(wrapper.text()).toContain('تحديث كتاب');
        expect(wrapper.text()).toContain('updated');
        expect(wrapper.text()).toContain('كتاب');
        expect(wrapper.text()).toContain('batch-1');
        expect(wrapper.find('pre').text()).toContain('"new"');
        expect(wrapper.find('a[href="/activities"]').exists()).toBe(true);
    });
});
