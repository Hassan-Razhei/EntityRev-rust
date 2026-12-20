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

import ManuscriptsCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };

const options = {
    statuses: [{ value: 'draft', label: 'مسودة' }],
    completeness_statuses: [{ value: 'complete', label: 'كاملة' }],
    authors: [{ id: 'author-1', label: 'ابن سينا' }],
    categories: [{ id: 'category-1', label: 'فلسفة' }],
    books: [{ id: 'book-1', label: 'الشفاء' }],
};

const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = () => {
    const wrapper = mount(ManuscriptsCreate, {
        props: options,
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.restoreAllMocks();
    mocks.post.mockReset();
    mocks.patch.mockReset();
    mocks.forms.length = 0;
    document.body.innerHTML = '';
});

describe('Manuscripts/Create form', () => {
    it('renders the missing manuscript fields', () => {
        const wrapper = mountPage();

        expect(wrapper.find('#parts').exists()).toBe(true);
        expect(wrapper.find('#quires_count').attributes('type')).toBe('number');
        expect(wrapper.find('#quires_count').attributes('min')).toBe('0');
        expect(wrapper.find('#lines_per_page').attributes('type')).toBe('number');
        expect(wrapper.find('#lines_per_page').attributes('min')).toBe('1');
        expect(wrapper.find('#inscriptions').exists()).toBe(true);
    });

    it('submits the new fields with numeric coercion and preserves existing fields', async () => {
        const wrapper = mountPage();

        await wrapper.find('#title').setValue('كتاب الشفاء');
        await wrapper.find('#parts').setValue('جزآن');
        await wrapper.find('#quires_count').setValue('14');
        await wrapper.find('#lines_per_page').setValue('21');
        await wrapper.find('#inscriptions').setValue('وقف على المدرسة');
        await wrapper.find('#book_id').setValue('book-1');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledTimes(1);
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).toHaveBeenCalledWith(
            '/manuscripts',
            expect.objectContaining({
                title: 'كتاب الشفاء',
                parts: 'جزآن',
                quires_count: 14,
                lines_per_page: 21,
                inscriptions: 'وقف على المدرسة',
                book_id: 'book-1',
                copy_hijri_year: null,
                century: null,
                folios_count: null,
                pages_count: 0,
            }),
        );
    });

    it('converts empty numeric strings to null on submit', async () => {
        const wrapper = mountPage();

        await wrapper.find('#title').setValue('مخطوطة');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/manuscripts',
            expect.objectContaining({
                title: 'مخطوطة',
                parts: '',
                quires_count: null,
                lines_per_page: null,
                inscriptions: '',
                pages_count: 0,
                folios_count: null,
                copy_hijri_year: null,
                century: null,
                book_id: null,
            }),
        );
    });

    it('shows validation errors for the new fields', async () => {
        const wrapper = mountPage();

        mocks.forms[0]!.errors.parts = 'الأجزاء طويلة جداً';
        mocks.forms[0]!.errors.quires_count = 'عدد الكراسات غير صالح';
        mocks.forms[0]!.errors.lines_per_page = 'عدد الأسطر غير صالح';
        mocks.forms[0]!.errors.inscriptions = 'القيود غير صالحة';
        await nextTick();

        expect(wrapper.text()).toContain('الأجزاء طويلة جداً');
        expect(wrapper.text()).toContain('عدد الكراسات غير صالح');
        expect(wrapper.text()).toContain('عدد الأسطر غير صالح');
        expect(wrapper.text()).toContain('القيود غير صالحة');
    });
});
