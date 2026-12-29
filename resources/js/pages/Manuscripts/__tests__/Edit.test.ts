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

import ManuscriptsEdit from '../Edit.vue';

const makeManuscript = (overrides: Record<string, unknown> = {}) => ({
    id: 'manuscript-1',
    title: 'كتاب الشفاء',
    original_title: 'الشقاء',
    work_code: 'MS-1',
    copy_symbol: 'A',
    status: 'draft',
    completeness_status: 'complete',
    is_restricted: false,
    catalog_number: '001/002',
    book_id: null,
    scribe: 'ابن سينا',
    copy_date: '1050هـ',
    copy_hijri_year: 1050,
    century: 5,
    script_type: 'نسخ',
    material_type: 'ورق',
    folios_count: 120,
    pages_count: 240,
    parts: 'جزآن',
    quires_count: 14,
    lines_per_page: 21,
    repository: 'المكتبة الوطنية',
    shelf_mark: 'MS-1',
    collection_name: 'مجموعة',
    country: 'سوريا',
    city: 'دمشق',
    incipit: 'البداية',
    explicit: 'النهاية',
    colophon: 'الكولوفون',
    inscriptions: 'وقف على المدرسة',
    cover_path: null,
    file_path: null,
    description: 'وصف المخطوطة',
    notes: 'ملاحظة',
    is_autograph: false,
    is_verified: false,
    authors: [],
    categories: [],
    ...overrides,
});

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };

const options = {
    statuses: [{ value: 'draft', label: 'مسودة' }],
    completeness_statuses: [{ value: 'complete', label: 'كاملة' }],
    authors: [{ id: 'author-1', label: 'ابن سينا' }],
    categories: [{ id: 'category-1', label: 'فلسفة' }],
    books: [{ id: 'book-1', label: 'الشفاء' }],
};

const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = (manuscript = makeManuscript()) => {
    const wrapper = mount(ManuscriptsEdit, {
        props: { manuscript: manuscript as never, ...options },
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

describe('Manuscripts/Edit form', () => {
    it('fills the missing fields from the manuscript', () => {
        const wrapper = mountPage();

        expect((wrapper.find('#parts').element as HTMLInputElement).value).toBe('جزآن');
        expect((wrapper.find('#quires_count').element as HTMLInputElement).value).toBe('14');
        expect((wrapper.find('#lines_per_page').element as HTMLInputElement).value).toBe('21');
        expect((wrapper.find('#inscriptions').element as HTMLTextAreaElement).value).toBe('وقف على المدرسة');
        expect((wrapper.find('#copy_symbol').element as HTMLInputElement).value).toBe('A');
    });

    it('initializes an empty copy symbol when null and shows the missing group hint', () => {
        const wrapper = mountPage(makeManuscript({ work_code: '', copy_symbol: null }));

        expect((wrapper.find('#copy_symbol').element as HTMLInputElement).value).toBe('');
        expect(wrapper.text()).toContain('أدخل رمز المصنف أولًا؛ الرمز بلا مجموعة قد يفقد معناه.');
    });

    it('patches the manuscript with transformed fields and preserves existing fields', async () => {
        const wrapper = mountPage();

        await wrapper.find('#title').setValue('كتاب الشفاء المنقح');
        await wrapper.find('#copy_symbol').setValue('B');
        await wrapper.find('#parts').setValue('ثلاثة أجزاء');
        await wrapper.find('#quires_count').setValue('18');
        await wrapper.find('#lines_per_page').setValue('23');
        await wrapper.find('#inscriptions').setValue('قيد جديد');
        await wrapper.find('form').trigger('submit');

        expect(mocks.patch).toHaveBeenCalledTimes(1);
        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith(
            '/manuscripts/manuscript-1',
            expect.objectContaining({
                title: 'كتاب الشفاء المنقح',
                copy_symbol: 'B',
                parts: 'ثلاثة أجزاء',
                quires_count: 18,
                lines_per_page: 23,
                inscriptions: 'قيد جديد',
                copy_hijri_year: 1050,
                century: 5,
                folios_count: 120,
                pages_count: 240,
                book_id: null,
            }),
        );
    });

    it('converts cleared numeric fields to null on submit', async () => {
        const wrapper = mountPage();

        await wrapper.find('#quires_count').setValue('');
        await wrapper.find('#lines_per_page').setValue('');
        await wrapper.find('form').trigger('submit');

        expect(mocks.patch).toHaveBeenCalledWith(
            '/manuscripts/manuscript-1',
            expect.objectContaining({
                quires_count: null,
                lines_per_page: null,
            }),
        );
    });

    it('shows validation errors for the new fields', async () => {
        const wrapper = mountPage();

        mocks.forms[0]!.errors.parts = 'الأجزاء طويلة جداً';
        mocks.forms[0]!.errors.quires_count = 'عدد الكراسات غير صالح';
        mocks.forms[0]!.errors.lines_per_page = 'عدد الأسطر غير صالح';
        mocks.forms[0]!.errors.inscriptions = 'القيود غير صالحة';
        mocks.forms[0]!.errors.copy_symbol = 'رمز النسخة مستخدم مسبقًا داخل نفس المصنف.';
        await nextTick();

        expect(wrapper.text()).toContain('الأجزاء طويلة جداً');
        expect(wrapper.text()).toContain('عدد الكراسات غير صالح');
        expect(wrapper.text()).toContain('عدد الأسطر غير صالح');
        expect(wrapper.text()).toContain('القيود غير صالحة');
        expect(wrapper.text()).toContain('رمز النسخة مستخدم مسبقًا داخل نفس المصنف.');
    });
});
