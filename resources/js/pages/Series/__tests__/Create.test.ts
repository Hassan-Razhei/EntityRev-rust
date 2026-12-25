// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    patch: vi.fn(),
    forms: [] as Array<{ errors: Record<string, string>; processing: boolean }>,
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');

    interface MockForm {
        [key: string]: unknown;
        errors: Record<string, string>;
        processing: boolean;
        transform: (callback: (data: Record<string, unknown>) => Record<string, unknown>) => MockForm;
        post: (url: string) => void;
        patch: (url: string) => void;
    }

    const Link = {
        name: 'Link',
        props: ['href'],
        template: '<a :href="href"><slot /></a>',
    };

    const useForm = (initial: Record<string, unknown>) => {
        let transformFn = (data: Record<string, unknown>) => data;
        const form = reactive({ ...initial, errors: {}, processing: false }) as unknown as MockForm;
        const snapshot = () => {
            const { errors: _errors, processing: _processing, ...data } = form;

            return data;
        };

        form.transform = (callback) => {
            transformFn = callback;

            return form;
        };
        form.post = (url: string) => {
            mocks.post(url, transformFn(snapshot()));
        };
        form.patch = (url: string) => {
            mocks.patch(url, transformFn(snapshot()));
        };

        mocks.forms.push(form as unknown as { errors: Record<string, string>; processing: boolean });

        return form;
    };

    return { Link, useForm };
});

import SeriesCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const authors = [{ id: 'author-1', label: 'ابن سينا' }];
const parents = [{ id: 'parent-1', label: 'سلسلة أصلية' }];
const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = () => {
    const wrapper = mount(SeriesCreate, {
        props: { authors, parents },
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

describe('Series/Create form', () => {
    it('submits an empty author as null and coerces order_column to a number', async () => {
        const wrapper = mountPage();

        await wrapper.find('#title').setValue('سلسلة التراث');
        await wrapper.find('#parent_id').setValue('parent-1');
        await wrapper.find('#kind').setValue('برنامج');
        await wrapper.find('#order_column').setValue('7');
        await wrapper.find('#description').setValue('وصف السلسلة');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledTimes(1);
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).toHaveBeenCalledWith(
            '/series',
            expect.objectContaining({
                title: 'سلسلة التراث',
                author_id: null,
                parent_id: 'parent-1',
                kind: 'برنامج',
                order_column: 7,
                description: 'وصف السلسلة',
            }),
        );
    });

    it('keeps the chosen author and defaults an empty order to zero', async () => {
        const wrapper = mountPage();

        await wrapper.find('#title').setValue('سلسلة');
        await wrapper.find('#author_id').setValue('author-1');
        await wrapper.find('#order_column').setValue('');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/series',
            expect.objectContaining({
                title: 'سلسلة',
                author_id: 'author-1',
                parent_id: null,
                kind: null,
                order_column: 0,
            }),
        );
    });
});
