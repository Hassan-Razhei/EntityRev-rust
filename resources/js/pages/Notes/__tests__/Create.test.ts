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
            const {
                errors: _errors,
                processing: _processing,
                transform: _transform,
                post: _post,
                patch: _patch,
                ...data
            } = form;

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

import NotesCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const options = {
    colors: [
        { value: 'yellow', label: 'أصفر' },
        { value: 'green', label: 'أخضر' },
    ],
    entities: [
        { entity_type: 'book', entity_type_label: 'كتاب', id: 'book-1', label: 'كتاب الشفاء' },
        { entity_type: 'manuscript', entity_type_label: 'مخطوطة', id: 'manuscript-1', label: 'مخطوطة نادرة' },
        { entity_type: 'content_node', entity_type_label: 'عقدة محتوى', id: 'node-1', label: 'فصل أول (باب)' },
    ],
};
const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = () => {
    const wrapper = mount(NotesCreate, {
        props: options,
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

describe('Notes/Create form', () => {
    it('filters entity options by type, resets the entity on type change and submits the boolean flag', async () => {
        const wrapper = mountPage();

        const typeSelect = wrapper.find('#entity_type');
        const entitySelect = wrapper.find('#entity_id');
        expect((entitySelect.element as HTMLSelectElement).disabled).toBe(true);

        await typeSelect.setValue('book');
        expect(
            entitySelect
                .findAll('option')
                .map((option) => ({ value: option.attributes('value'), text: option.text() })),
        ).toEqual([
            { value: '', text: 'اختر الكيان...' },
            { value: 'book-1', text: 'كتاب الشفاء' },
        ]);

        await entitySelect.setValue('book-1');
        await typeSelect.setValue('manuscript');
        expect((wrapper.find('#entity_id').element as HTMLSelectElement).value).toBe('');
        expect(
            wrapper
                .find('#entity_id')
                .findAll('option')
                .map((option) => option.attributes('value')),
        ).toEqual(['', 'manuscript-1']);

        await typeSelect.setValue('book');
        await wrapper.find('#entity_id').setValue('book-1');
        await wrapper.find('#content').setValue('ملاحظة مهمة');
        await wrapper.find('#highlight_text').setValue('نص مظلل');
        await wrapper.find('#highlight_color').setValue('green');
        await wrapper.find('#node_id').setValue('node-1');
        await wrapper.find('#anchor_id').setValue('paragraph-1');
        await wrapper.find('input[type="checkbox"]').setValue(false);
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledTimes(1);
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).toHaveBeenCalledWith('/notes', {
            entity_type: 'book',
            entity_id: 'book-1',
            node_id: 'node-1',
            content: 'ملاحظة مهمة',
            highlight_text: 'نص مظلل',
            highlight_color: 'green',
            anchor_id: 'paragraph-1',
            is_private: false,
        });
    });
});
