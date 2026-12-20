// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    patch: vi.fn(),
    uploadResourceFile: vi.fn(),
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

vi.mock('../../../composables/resourceUpload', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../composables/resourceUpload')>();

    return { ...actual, uploadResourceFile: mocks.uploadResourceFile };
});

import BooksCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const options = {
    statuses: [
        { value: 'draft', label: 'مسودة' },
        { value: 'published', label: 'منشور' },
    ],
    authors: [
        { id: 'author-1', label: 'ابن سينا' },
        { id: 'author-2', label: 'ابن رشد' },
    ],
    categories: [
        { id: 'category-1', label: 'فلسفة' },
        { id: 'category-2', label: 'طب' },
    ],
};
const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = () => {
    const wrapper = mount(BooksCreate, {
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
    mocks.uploadResourceFile.mockReset();
    mocks.forms.length = 0;
    document.body.innerHTML = '';
});

describe('Books/Create form', () => {
    it('submits relation id arrays and coerced volume/page counts', async () => {
        const wrapper = mountPage();

        await wrapper.find('#title').setValue('كتاب الشفاء');
        await wrapper.find('#author_death_hijri_year').setValue('');
        await wrapper.find('#volumes_count').setValue('2');
        await wrapper.find('#pages_count').setValue('300');
        await wrapper.find('#author_ids').setValue(['author-1', 'author-2']);
        await wrapper.find('#category_ids').setValue(['category-1']);
        await wrapper.findAll('input[type="checkbox"]')[1]!.setValue(true);
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledTimes(1);
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).toHaveBeenCalledWith(
            '/books',
            expect.objectContaining({
                title: 'كتاب الشفاء',
                author_death_hijri_year: null,
                volumes_count: 2,
                pages_count: 300,
                author_ids: ['author-1', 'author-2'],
                category_ids: ['category-1'],
                is_featured: true,
                is_restricted: false,
                status: 'draft',
            }),
        );
    });

    it('falls back to default volumes/pages and empty relations', async () => {
        const wrapper = mountPage();

        await wrapper.find('#title').setValue('كتاب');
        await wrapper.find('#volumes_count').setValue('');
        await wrapper.find('#pages_count').setValue('');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/books',
            expect.objectContaining({
                title: 'كتاب',
                author_death_hijri_year: null,
                volumes_count: 1,
                pages_count: 0,
                author_ids: [],
                category_ids: [],
            }),
        );
    });

    it('uploads a selected cover and sends the stored path in the form payload', async () => {
        mocks.uploadResourceFile.mockResolvedValueOnce({
            url: '/storage/covers/uploaded.png',
            path: 'covers/uploaded.png',
            mime: 'image/png',
            size: 123,
            name: 'cover.png',
        });
        const wrapper = mountPage();
        const coverInput = wrapper.find('#cover_path_file');

        Object.defineProperty(coverInput.element, 'files', {
            value: [new File(['x'], 'cover.png', { type: 'image/png' })],
            configurable: true,
        });
        await coverInput.trigger('change');
        await flushPromises();

        expect(mocks.uploadResourceFile).toHaveBeenCalledWith(
            '/uploads/covers',
            expect.any(File),
            expect.objectContaining({ onProgress: expect.any(Function) }),
        );
        expect((wrapper.find('#cover_path').element as HTMLInputElement).value).toBe('covers/uploaded.png');

        await wrapper.find('#title').setValue('كتاب مغلّف');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/books',
            expect.objectContaining({ title: 'كتاب مغلّف', cover_path: 'covers/uploaded.png' }),
        );
    });

    it('keeps the current path, shows upload failures and still submits manual paths', async () => {
        mocks.uploadResourceFile.mockRejectedValueOnce(new Error('تعذر رفع الملف.'));
        const wrapper = mountPage();
        const coverInput = wrapper.find('#cover_path_file');

        Object.defineProperty(coverInput.element, 'files', {
            value: [new File(['x'], 'cover.png', { type: 'image/png' })],
            configurable: true,
        });
        await coverInput.trigger('change');
        await flushPromises();

        expect(wrapper.find('[data-test="upload-error"]').text()).toBe('تعذر رفع الملف.');
        expect((wrapper.find('#cover_path').element as HTMLInputElement).value).toBe('');

        await wrapper.find('#title').setValue('كتاب بمسار يدوي');
        await wrapper.find('#cover_path').setValue('covers/manual.png');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/books',
            expect.objectContaining({ cover_path: 'covers/manual.png' }),
        );
    });
});
