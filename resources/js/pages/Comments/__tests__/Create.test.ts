// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    patch: vi.fn(),
    forms: [] as Array<{ errors: Record<string, string> }>,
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

        mocks.forms.push(form as unknown as { errors: Record<string, string> });

        return form;
    };

    return { Link, useForm };
});

import CommentsCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const props = {
    entities: [
        { entity_type: 'book', entity_type_label: 'كتاب', id: 'book-1', label: 'كتاب الشفاء' },
        { entity_type: 'book', entity_type_label: 'كتاب', id: 'book-2', label: 'كتاب القانون' },
        { entity_type: 'audio', entity_type_label: 'صوتي', id: 'audio-1', label: 'درس صوتي' },
    ],
    comments: [
        { id: 'comment-1', entity_type: 'book', entity_id: 'book-1', label: 'أحمد: تعليق أول' },
        { id: 'comment-2', entity_type: 'book', entity_id: 'book-1', label: 'سارة: تعليق ثانٍ' },
        { id: 'comment-3', entity_type: 'book', entity_id: 'book-2', label: 'خالد: تعليق آخر' },
        { id: 'comment-4', entity_type: 'audio', entity_id: 'audio-1', label: 'ليلى: تعليق صوتي' },
    ],
};

const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = () => {
    const wrapper = mount(CommentsCreate, {
        props,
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

describe('Comments/Create reply target', () => {
    it('offers only comments of the selected entity and submits the chosen parent_id', async () => {
        const wrapper = mountPage();

        expect(wrapper.find('#parent_id').attributes('disabled')).toBeDefined();

        await wrapper.find('#entity_type').setValue('book');
        await wrapper.find('#entity_id').setValue('book-1');
        await nextTick();

        const options = wrapper.findAll('#parent_id option').map((option) => option.text());
        expect(options).toEqual(['بدون تعليق أب', 'أحمد: تعليق أول', 'سارة: تعليق ثانٍ']);

        await wrapper.find('#parent_id').setValue('comment-2');
        await wrapper.find('#content').setValue('رد على التعليق');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/comments',
            expect.objectContaining({
                entity_type: 'book',
                entity_id: 'book-1',
                parent_id: 'comment-2',
                content: 'رد على التعليق',
            }),
        );
    });

    it('clears the parent when the entity changes and sends null without a reply target', async () => {
        const wrapper = mountPage();

        await wrapper.find('#entity_type').setValue('book');
        await wrapper.find('#entity_id').setValue('book-1');
        await nextTick();
        await wrapper.find('#parent_id').setValue('comment-1');
        await nextTick();

        await wrapper.find('#entity_id').setValue('book-2');
        await nextTick();

        expect((wrapper.find('#parent_id').element as HTMLSelectElement).value).toBe('');
        expect(wrapper.findAll('#parent_id option').map((option) => option.text())).toEqual([
            'بدون تعليق أب',
            'خالد: تعليق آخر',
        ]);

        await wrapper.find('#content').setValue('تعليق جديد');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith('/comments', expect.objectContaining({ parent_id: null }));

        await wrapper.find('#entity_type').setValue('audio');
        await nextTick();

        expect((wrapper.find('#entity_id').element as HTMLSelectElement).value).toBe('');
        expect((wrapper.find('#parent_id').element as HTMLSelectElement).value).toBe('');
        expect(wrapper.find('#parent_id').attributes('disabled')).toBeDefined();
    });

    it('shows reply validation errors from the server', async () => {
        const wrapper = mountPage();

        mocks.forms[0]!.errors.parent_id = 'التعليق الأب غير موجود أو لا ينتمي إلى الكيان نفسه.';
        await nextTick();

        expect(wrapper.text()).toContain('التعليق الأب غير موجود أو لا ينتمي إلى الكيان نفسه.');
    });
});
