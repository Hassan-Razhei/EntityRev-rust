// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    delete: vi.fn(),
    post: vi.fn(),
    confirmAction: vi.fn(),
    page: { props: { auth: { user: { id: 'user-1', role: 'super_admin', can: { soft_delete: true } } } } },
}));
vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
    usePage: () => mocks.page,
    router: { get: mocks.get, delete: mocks.delete, post: mocks.post },
}));
vi.mock('../../../composables/confirmDialog', () => ({ confirmAction: mocks.confirmAction }));
import NotesIndex from '../Index.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeNotes = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'note-1',
            content: 'ملاحظة بحثية',
            highlight_text: 'نص مظلل',
            highlight_color: 'yellow',
            is_private: true,
            user_id: 'user-1',
            created_at: '2026-01-01T10:00:00Z',
            user: { name: 'أحمد' },
            entity: { title: 'كتاب الشفاء' },
        },
    ],
    links: [{ url: '/notes?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (notes = makeNotes()) => {
    const w = mount(NotesIndex, {
        props: { notes: notes as never, filters: { q: '', highlight_color: null } },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(w);
    return w;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.get.mockReset();
    mocks.delete.mockReset();
    mocks.confirmAction.mockReset();
    mocks.page.props.auth = { user: { id: 'user-1', role: 'super_admin', can: { soft_delete: true } } };
    document.body.innerHTML = '';
});
describe('Notes/Index', () => {
    it('renders cards, filters and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('ملاحظة بحثية');
        expect(wrapper.text()).toContain('أحمد');
        expect(wrapper.text()).toContain('أصفر');
        expect(wrapper.text()).toContain('خاصة');
        expect(wrapper.text()).toContain('كتاب الشفاء');
        await wrapper.find('input[type="search"]').setValue('بحث');
        await wrapper.find('select').setValue('green');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith(
            '/notes',
            { q: 'بحث', highlight_color: 'green' },
            { preserveState: true, replace: true },
        );
        expect(mountPage(makeNotes({ data: [], links: [], total: 0 })).text()).toContain('لا توجد ملاحظات مطابقة.');
    });
    it('deletes after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'حذف')!
            .trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/notes/note-1');
    });
});
