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
import SeriesEdit from '../Edit.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const series = {
    id: 'series-1',
    title: 'سلسلة التراث',
    author_id: 'author-1',
    parent_id: 'parent-1',
    kind: 'برنامج',
    order_column: 3,
    description: 'وصف',
};
const authors = [{ id: 'author-1', label: 'ابن سينا' }];
const parents = [
    { id: 'parent-1', label: 'سلسلة أصلية' },
    { id: 'parent-2', label: 'سلسلة أخرى' },
];
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(SeriesEdit, {
        props: { series, authors, parents },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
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

describe('Series/Edit form', () => {
    it('fills fields and patches the transformed series', async () => {
        const wrapper = mountPage();
        expect((wrapper.find('#title').element as HTMLInputElement).value).toBe('سلسلة التراث');
        expect((wrapper.find('#kind').element as HTMLInputElement).value).toBe('برنامج');
        await wrapper.find('#title').setValue('سلسلة التراث الإسلامي');
        await wrapper.find('#author_id').setValue('');
        await wrapper.find('#parent_id').setValue('parent-2');
        await wrapper.find('#kind').setValue('');
        await wrapper.find('#order_column').setValue('0');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith(
            '/series/series-1',
            expect.objectContaining({
                title: 'سلسلة التراث الإسلامي',
                author_id: null,
                parent_id: 'parent-2',
                kind: null,
                order_column: 0,
                description: 'وصف',
            }),
        );
    });
});
