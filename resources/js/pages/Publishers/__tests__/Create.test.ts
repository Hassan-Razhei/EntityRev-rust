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
        form.transform = (callback: (data: Record<string, unknown>) => Record<string, unknown>) => {
            transformFn = callback;
            return form;
        };
        form.post = (url: string) => mocks.post(url, transformFn({ ...form }));
        form.patch = (url: string) => mocks.patch(url, transformFn({ ...form }));
        mocks.forms.push(form as { errors: Record<string, string> });
        return form;
    };
    return { Link, useForm };
});

vi.mock('../../../composables/resourceUpload', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../composables/resourceUpload')>();
    return { ...actual, uploadResourceFile: mocks.uploadResourceFile };
});

import PublishersCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(PublishersCreate, { global: { stubs: { AppLayout: AppLayoutStub } } });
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

describe('Publishers/Create form', () => {
    it('submits publisher fields with numeric coercion and manual logo path', async () => {
        const wrapper = mountPage();
        await wrapper.find('#name').setValue('دار المعرفة');
        await wrapper.find('#country_code').setValue('SA');
        await wrapper.find('#city').setValue('الرياض');
        await wrapper.find('#website_url').setValue('https://example.com');
        await wrapper.find('#establishment_year').setValue('1950');
        await wrapper.find('#logo_path').setValue('logos/manual.png');
        await wrapper.find('input[type="checkbox"]').setValue(true);
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/publishers',
            expect.objectContaining({
                name: 'دار المعرفة',
                country_code: 'SA',
                city: 'الرياض',
                website_url: 'https://example.com',
                establishment_year: 1950,
                logo_path: 'logos/manual.png',
                is_academic: true,
            }),
        );
    });

    it('uploads a logo file and sends the returned path', async () => {
        mocks.uploadResourceFile.mockResolvedValueOnce({
            url: '/storage/logos/random.png',
            path: 'logos/random.png',
            mime: 'image/png',
            size: 10,
            name: 'logo.png',
        });
        const wrapper = mountPage();
        const input = wrapper.find('#logo_path_file');
        Object.defineProperty(input.element, 'files', {
            value: [new File(['x'], 'logo.png', { type: 'image/png' })],
            configurable: true,
        });
        await input.trigger('change');
        await flushPromises();

        expect((wrapper.find('#logo_path').element as HTMLInputElement).value).toBe('logos/random.png');
        await wrapper.find('#name').setValue('دار النشر');
        await wrapper.find('form').trigger('submit');
        expect(mocks.post).toHaveBeenCalledWith('/publishers', expect.objectContaining({ logo_path: 'logos/random.png' }));
    });

    it('shows upload failure messages and keeps the previous path', async () => {
        mocks.uploadResourceFile.mockRejectedValueOnce(new Error('تعذر رفع الملف.'));
        const wrapper = mountPage();
        await wrapper.find('#logo_path').setValue('logos/old.png');
        const input = wrapper.find('#logo_path_file');
        Object.defineProperty(input.element, 'files', {
            value: [new File(['x'], 'logo.png', { type: 'image/png' })],
            configurable: true,
        });
        await input.trigger('change');
        await flushPromises();

        expect(wrapper.find('[data-test="upload-error"]').text()).toBe('تعذر رفع الملف.');
        expect((wrapper.find('#logo_path').element as HTMLInputElement).value).toBe('logos/old.png');
    });
});
