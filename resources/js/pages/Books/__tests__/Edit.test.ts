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
vi.mock('../../../composables/resourceUpload', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../composables/resourceUpload')>();
    return { ...actual, uploadResourceFile: mocks.uploadResourceFile };
});
import BooksEdit from '../Edit.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const book = {
    id: 'book-1', title: 'كتاب الشفاء', subtitle: 'الشفاء', original_title: 'Al-Shifa', isbn: '978-1', author: 'ابن سينا',
    status: 'verified', author_death_hijri_year: 428, volumes_count: 2, pages_count: 480, ddc_number: '100',
    lc_classification: 'B1', cover_path: 'covers/book.png', file_path: 'books/book.pdf', abstract_text: 'ملخص',
    description: 'وصف', is_restricted: false, is_featured: true, authors: [{ id: 'author-1', full_name: 'ابن سينا' }],
    categories: [{ id: 'category-1', name: 'فلسفة' }],
};
const options = {
    statuses: [{ value: 'verified', label: 'موثّق' }, { value: 'published', label: 'منشور' }],
    authors: [{ id: 'author-1', label: 'ابن سينا' }, { id: 'author-2', label: 'ابن رشد' }],
    categories: [{ id: 'category-1', label: 'فلسفة' }],
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => { const w = mount(BooksEdit, { props: { book, ...options }, global: { stubs: { AppLayout: AppLayoutStub } } }); wrappers.push(w); return w; };
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); mocks.post.mockReset(); mocks.patch.mockReset(); mocks.uploadResourceFile.mockReset(); mocks.forms.length = 0; document.body.innerHTML = ''; });
describe('Books/Edit form', () => {
    it('fills existing fields and patches transformed data', async () => {
        const wrapper = mountPage();
        expect((wrapper.find('#title').element as HTMLInputElement).value).toBe('كتاب الشفاء');
        expect((wrapper.find('#cover_path').element as HTMLInputElement).value).toBe('covers/book.png');
        await wrapper.find('#title').setValue('كتاب الشفاء المنقّح');
        await wrapper.find('#volumes_count').setValue('3');
        await wrapper.find('#author_death_hijri_year').setValue('');
        await wrapper.find('#author_ids').setValue(['author-1', 'author-2']);
        await wrapper.find('form').trigger('submit');
        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith('/books/book-1', expect.objectContaining({
            title: 'كتاب الشفاء المنقّح', volumes_count: 3, author_death_hijri_year: null, pages_count: 480,
            author_ids: ['author-1', 'author-2'], category_ids: ['category-1'], cover_path: 'covers/book.png', file_path: 'books/book.pdf',
        }));
    });
    it('uploads a replacement cover and patches its path', async () => {
        mocks.uploadResourceFile.mockResolvedValueOnce({ url: '/storage/covers/new.png', path: 'covers/new.png', mime: 'image/png', size: 1, name: 'new.png' });
        const wrapper = mountPage();
        const input = wrapper.find('#cover_path_file');
        Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'new.png', { type: 'image/png' })], configurable: true });
        await input.trigger('change'); await flushPromises();
        expect((wrapper.find('#cover_path').element as HTMLInputElement).value).toBe('covers/new.png');
        await wrapper.find('form').trigger('submit');
        expect(mocks.patch).toHaveBeenCalledWith('/books/book-1', expect.objectContaining({ cover_path: 'covers/new.png' }));
    });
});
