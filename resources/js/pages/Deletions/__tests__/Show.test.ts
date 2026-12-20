// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
}));
import DeletionsShow from '../Show.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const deletion = {
    id: 'deletion-1', entity_type: 'book', entity_id: 'book-1', reason: 'مخالف', snapshot_data: { title: 'كتاب محذوف' },
    deleted_at: '2026-01-01T10:00:00Z', user: { name: 'أحمد' },
};
const wrappers: Array<{ unmount: () => void }> = [];
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); document.body.innerHTML = ''; });

describe('Deletions/Show', () => {
    it('renders deletion details and the snapshot', () => {
        const wrapper = mount(DeletionsShow, { props: { deletion }, global: { stubs: { AppLayout: AppLayoutStub } } });
        wrappers.push(wrapper);
        expect(wrapper.text()).toContain('كتاب');
        expect(wrapper.text()).toContain('book-1');
        expect(wrapper.text()).toContain('أحمد');
        expect(wrapper.text()).toContain('مخالف');
        expect(wrapper.find('pre').text()).toContain('كتاب محذوف');
        expect(wrapper.find('a[href="/deletions"]').exists()).toBe(true);
    });
});
