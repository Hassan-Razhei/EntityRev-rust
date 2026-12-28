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
import CommentsShow from '../Show.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const comment = {
    id: 'comment-1',
    content: 'نص التعليق',
    status: 'approved',
    is_internal: true,
    anchor_id: 'para-1',
    created_at: '2026-01-01T10:00:00Z',
    user: { name: 'أحمد' },
    entity: { title: 'كتاب الشفاء' },
    parent: {
        id: 'parent-1',
        content: 'التعليق الأب',
        status: 'approved',
        is_internal: false,
        anchor_id: null,
        created_at: '2026-01-01T09:00:00Z',
    },
    replies: [
        {
            id: 'reply-1',
            content: 'رد أول',
            status: 'approved',
            is_internal: false,
            anchor_id: null,
            created_at: '2026-01-02T10:00:00Z',
        },
    ],
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const w = mount(CommentsShow, { props: { comment }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(w);
    return w;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.delete.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});
describe('Comments/Show', () => {
    it('renders comment, parent and replies', () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('نص التعليق');
        expect(wrapper.text()).toContain('أحمد');
        expect(wrapper.text()).toContain('داخلي');
        expect(wrapper.text()).toContain('كتاب الشفاء');
        expect(wrapper.text()).toContain('التعليق الأب');
        expect(wrapper.text()).toContain('رد أول');
        expect(wrapper.find('a[href="/comments/comment-1/edit"]').exists()).toBe(true);
    });
    it('confirms before deleting', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const destroy = wrapper.findAll('button').find((b) => b.text().trim() === 'حذف')!;
        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.delete).not.toHaveBeenCalled();
        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/comments/comment-1');
    });
});
