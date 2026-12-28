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
import NotesShow from '../Show.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const note = {
    id: 'note-1',
    content: 'ملاحظة بحثية',
    highlight_text: 'نص مظلل',
    highlight_color: 'yellow',
    is_private: true,
    anchor_id: 'para-2',
    created_at: '2026-01-01T10:00:00Z',
    user: { name: 'أحمد' },
    entity: { title: 'كتاب الشفاء' },
    node: { title: 'فصل أول' },
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const w = mount(NotesShow, { props: { note }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(w);
    return w;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.delete.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});
describe('Notes/Show', () => {
    it('renders note content, highlight and related entity', () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('ملاحظة بحثية');
        expect(wrapper.text()).toContain('نص مظلل');
        expect(wrapper.text()).toContain('خاصة');
        expect(wrapper.text()).toContain('كتاب الشفاء');
        expect(wrapper.text()).toContain('فصل أول');
    });
    it('confirms before deleting', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper
            .findAll('button')
            .find((b) => b.text().trim() === 'حذف')!
            .trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/notes/note-1');
    });
});
