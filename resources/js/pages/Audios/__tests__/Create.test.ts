// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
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

import AudiosCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const options = {
    statuses: [{ value: 'draft', label: 'مسودة' }],
    transcription_statuses: [{ value: 'not_started', label: 'لم يبدأ' }],
    authors: [{ id: 'author-1', label: 'ابن سينا' }],
    categories: [
        { id: 'category-1', label: 'فلسفة' },
        { id: 'category-2', label: 'طب' },
    ],
    books: [{ id: 'book-1', label: 'كتاب الشفاء' }],
    series: [{ id: 'series-1', label: 'سلسلة التراث' }],
    base_audios: [{ id: 'audio-1', label: 'التسجيل الأصلي' }],
};
const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = () => {
    const wrapper = mount(AudiosCreate, {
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

describe('Audios/Create form', () => {
    it('renders the copy symbol field with an event hint and submits its value', async () => {
        const wrapper = mountPage();
        const input = wrapper.find('#copy_symbol');

        expect(input.exists()).toBe(true);
        expect(input.attributes('type')).toBe('text');
        expect(input.attributes('maxlength')).toBe('20');
        expect(input.attributes('dir')).toBe('auto');
        expect(wrapper.text()).toContain('رمز التسجيل');
        expect(wrapper.text()).toContain('أدخل رمز الحدث أولًا؛ الرمز بلا مجموعة قد يفقد معناه.');

        await wrapper.find('#event_code').setValue('EV-1');
        await nextTick();
        expect(wrapper.text()).not.toContain('أدخل رمز الحدث أولًا؛ الرمز بلا مجموعة قد يفقد معناه.');

        await wrapper.find('#title').setValue('الدرس الأول');
        await wrapper.find('#copy_symbol').setValue('ج');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/audios',
            expect.objectContaining({
                event_code: 'EV-1',
                copy_symbol: 'ج',
            }),
        );
    });

    it('shows the copy symbol validation error', async () => {
        const wrapper = mountPage();

        mocks.forms[0]!.errors.copy_symbol = 'رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.';
        await nextTick();

        expect(wrapper.text()).toContain('رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.');
    });

    it('submits relation arrays, numeric coercions and null IDs', async () => {
        const wrapper = mountPage();

        await wrapper.find('#title').setValue('الدرس الأول');
        await wrapper.find('#series_id').setValue('series-1');
        await wrapper.find('#base_audio_id').setValue('audio-1');
        await wrapper.find('#keep_priority').setValue('9');
        await wrapper.find('#episode_number').setValue('4');
        await wrapper.find('#recording_hijri_year').setValue('');
        await wrapper.find('#duration_ms').setValue('65000');
        await wrapper.find('#bitrate').setValue('');
        await wrapper.find('#sample_rate').setValue('');
        await wrapper.find('#book_id').setValue('');
        await wrapper.find('#author_ids').setValue(['author-1']);
        await wrapper.find('#category_ids').setValue(['category-1', 'category-2']);
        const checkboxes = wrapper.findAll('input[type="checkbox"]');
        await checkboxes[0]!.setValue(true);
        await checkboxes[1]!.setValue(true);
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledTimes(1);
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).toHaveBeenCalledWith(
            '/audios',
            expect.objectContaining({
                title: 'الدرس الأول',
                series_id: 'series-1',
                base_audio_id: 'audio-1',
                keep_priority: 9,
                episode_number: 4,
                recording_hijri_year: null,
                duration_ms: 65000,
                bitrate: null,
                sample_rate: null,
                book_id: null,
                author_ids: ['author-1'],
                category_ids: ['category-1', 'category-2'],
                is_featured: true,
                is_restricted: true,
            }),
        );
    });

    it('submits empty optional values as null and default duration as zero', async () => {
        const wrapper = mountPage();

        await wrapper.find('#title').setValue('تسجيل');
        await wrapper.find('#book_id').setValue('book-1');
        await wrapper.find('#duration_ms').setValue('');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/audios',
            expect.objectContaining({
                title: 'تسجيل',
                copy_symbol: '',
                series_id: null,
                base_audio_id: null,
                keep_priority: 1,
                book_id: 'book-1',
                episode_number: null,
                recording_hijri_year: null,
                duration_ms: 0,
                bitrate: null,
                sample_rate: null,
                author_ids: [],
                category_ids: [],
            }),
        );
    });
});
