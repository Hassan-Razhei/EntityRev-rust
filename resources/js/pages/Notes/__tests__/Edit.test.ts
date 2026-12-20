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
import NotesEdit from '../Edit.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const note = { id: 'note-1', content: 'ملاحظة', highlight_text: 'نص مظلل', highlight_color: 'yellow', is_private: false };
const colors = [{ value: 'yellow', label: 'أصفر' }, { value: 'green', label: 'أخضر' }];
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => { const w = mount(NotesEdit, { props: { note, colors }, global: { stubs: { AppLayout: AppLayoutStub } } }); wrappers.push(w); return w; };
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); mocks.post.mockReset(); mocks.patch.mockReset(); mocks.forms.length = 0; document.body.innerHTML = ''; });
describe('Notes/Edit form', () => {
    it('fills fields and patches the note', async () => {
        const wrapper = mountPage();
        expect((wrapper.find('#content').element as HTMLTextAreaElement).value).toBe('ملاحظة');
        await wrapper.find('#content').setValue('ملاحظة معدّلة');
        await wrapper.find('#highlight_color').setValue('green');
        await wrapper.find('input[type="checkbox"]').setValue(true);
        await wrapper.find('form').trigger('submit');
        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith('/notes/note-1', expect.objectContaining({ content: 'ملاحظة معدّلة', highlight_color: 'green', is_private: true }));
    });
});
