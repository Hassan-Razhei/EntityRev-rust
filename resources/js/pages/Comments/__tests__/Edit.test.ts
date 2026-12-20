// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({ post: vi.fn(), patch: vi.fn(), forms: [] as Array<{ errors: Record<string, string> }> }));
vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    const Link = { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' };
    const useForm = (initial: Record<string, unknown>) => {
        let transformFn = (data: Record<string, unknown>) => data;
        const form = reactive({ ...initial, errors: {}, processing: false }) as Record<string, unknown>;
        const snapshot = () => {
            const { errors: _e, processing: _p, ...data } = form;
            return data;
        };
        form.transform = (callback: (data: Record<string, unknown>) => Record<string, unknown>) => {
            transformFn = callback;
            return form;
        };
        form.post = (url: string) => mocks.post(url, transformFn(snapshot()));
        form.patch = (url: string) => mocks.patch(url, transformFn(snapshot()));
        mocks.forms.push(form as { errors: Record<string, string> });
        return form;
    };
    return { Link, useForm };
});
import CommentsEdit from '../Edit.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const comment = { id: 'comment-1', content: 'تعليق قديم', status: 'approved', is_internal: false };
const statuses = [{ value: 'approved', label: 'معتمد' }, { value: 'flagged', label: 'مبلّغ عنه' }];
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => { const w = mount(CommentsEdit, { props: { comment, statuses }, global: { stubs: { AppLayout: AppLayoutStub } } }); wrappers.push(w); return w; };
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); mocks.post.mockReset(); mocks.patch.mockReset(); mocks.forms.length = 0; document.body.innerHTML = ''; });
describe('Comments/Edit form', () => {
    it('fills fields and patches the comment', async () => {
        const wrapper = mountPage();
        expect((wrapper.find('#content').element as HTMLTextAreaElement).value).toBe('تعليق قديم');
        await wrapper.find('#content').setValue('تعليق معدّل');
        await wrapper.find('#status').setValue('flagged');
        await wrapper.find('input[type="checkbox"]').setValue(true);
        await wrapper.find('form').trigger('submit');
        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith('/comments/comment-1', expect.objectContaining({ content: 'تعليق معدّل', status: 'flagged', is_internal: true }));
    });
});
