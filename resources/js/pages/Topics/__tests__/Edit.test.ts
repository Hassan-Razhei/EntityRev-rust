// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    patch: vi.fn(),
    uploadResourceFile: vi.fn(),
    forms: [] as Array<{ errors: Record<string, string> }>,
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    const Link = { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' };
    const useForm = (initial: Record<string, unknown>) => {
        let transformFn = (data: Record<string, unknown>) => data;
        const form = reactive({ ...initial, errors: {}, processing: false }) as Record<string, unknown>;
        const snapshot = () => {
            const { errors: _errors, processing: _processing, ...data } = form;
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
import TopicsEdit from '../Edit.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const topic = { id: 'topic-1', name: 'التوحيد', parent_id: 'parent-1', description: 'وصف' };
const parents = [{ id: 'parent-1', name: 'العقيدة' }];
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(TopicsEdit, { props: { topic, parents }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.post.mockReset();
    mocks.patch.mockReset();
    mocks.forms.length = 0;
    document.body.innerHTML = '';
});

describe('Topics/Edit form', () => {
    it('fills fields and patches the topic', async () => {
        const wrapper = mountPage();
        expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('التوحيد');
        await wrapper.find('#name').setValue('التوحيد وصفات الله');
        await wrapper.find('#parent_id').setValue('');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith(
            '/topics/topic-1',
            expect.objectContaining({ name: 'التوحيد وصفات الله', parent_id: null }),
        );
    });
});
