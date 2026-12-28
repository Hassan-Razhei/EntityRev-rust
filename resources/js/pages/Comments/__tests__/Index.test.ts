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
import CommentsIndex from '../Index.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeComments = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'comment-1',
            content: 'تعليق مفيد',
            status: 'approved',
            is_internal: false,
            user_id: 'user-1',
            created_at: '2026-01-01T10:00:00Z',
            user: { name: 'أحمد' },
            entity: { title: 'كتاب الشفاء' },
        },
    ],
    links: [{ url: '/comments?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (comments = makeComments()) => {
    const w = mount(CommentsIndex, {
        props: { comments: comments as never, filters: { q: '', status: null } },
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
describe('Comments/Index', () => {
    it('renders cards, filters and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('تعليق مفيد');
        expect(wrapper.text()).toContain('أحمد');
        expect(wrapper.text()).toContain('معتمد');
        expect(wrapper.text()).toContain('كتاب الشفاء');
        await wrapper.find('input[type="search"]').setValue('مفيد');
        await wrapper.find('select').setValue('flagged');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith(
            '/comments',
            { q: 'مفيد', status: 'flagged' },
            { preserveState: true, replace: true },
        );
        expect(mountPage(makeComments({ data: [], links: [], total: 0 })).text()).toContain('لا توجد تعليقات مطابقة.');
    });
    it('hides edit and delete actions from users who do not own the comment', () => {
        mocks.page.props.auth = { user: { id: 'viewer-1', role: 'researcher', can: { soft_delete: false } } };
        const owned = { ...makeComments().data[0]!, user_id: 'owner-1' };
        const wrapper = mountPage(makeComments({ data: [owned] }));

        expect(wrapper.findAll('a').some((link) => link.text() === 'تعديل')).toBe(false);
        expect(wrapper.findAll('button').some((button) => button.text() === 'حذف')).toBe(false);

        mocks.page.props.auth = { user: { id: 'owner-1', role: 'researcher', can: { soft_delete: false } } };
        const ownerWrapper = mountPage(makeComments({ data: [owned] }));
        expect(ownerWrapper.findAll('a').some((link) => link.text() === 'تعديل')).toBe(true);
        expect(ownerWrapper.findAll('button').some((button) => button.text() === 'حذف')).toBe(true);
    });

    it('deletes after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'حذف')!
            .trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/comments/comment-1');
    });
});
