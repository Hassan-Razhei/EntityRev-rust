// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    upload: vi.fn(),
}));

vi.mock('../../../composables/resourceUpload', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../composables/resourceUpload')>();

    return { ...actual, uploadResourceFile: mocks.upload };
});

import FileUploadField from '../FileUploadField.vue';
import { IMAGE_UPLOAD_RULES } from '../../../composables/resourceUpload';

const wrappers: Array<{ unmount: () => void }> = [];

const mountField = (props: Record<string, unknown> = {}) => {
    const wrapper = mount(FileUploadField, {
        props: {
            id: 'cover_path',
            label: 'مسار الغلاف',
            modelValue: '',
            endpoint: '/uploads/covers',
            uploadLabel: 'رفع صورة الغلاف',
            ...IMAGE_UPLOAD_RULES,
            ...props,
        },
    });
    wrappers.push(wrapper);

    return wrapper;
};

const chooseFile = async (wrapper: ReturnType<typeof mountField>, file: File) => {
    const input = wrapper.find('#cover_path_file');

    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.upload.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('FileUploadField', () => {
    it('uploads a selected file, shows preview and progress, and emits the stored path', async () => {
        let resolveUpload: (value: unknown) => void = () => undefined;
        let reportProgress: (value: number) => void = () => undefined;
        mocks.upload.mockImplementation((url: string, file: File, options: { onProgress?: (value: number) => void }) => {
            reportProgress = options.onProgress ?? reportProgress;

            return new Promise((resolve) => {
                resolveUpload = resolve;
            });
        });
        const createObjectURL = vi.fn(() => 'blob:preview');
        const revokeObjectURL = vi.fn();
        vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

        const wrapper = mountField();
        const image = new File(['x'], 'cover.png', { type: 'image/png' });

        await chooseFile(wrapper, image);

        expect(mocks.upload).toHaveBeenCalledWith(
            '/uploads/covers',
            image,
            expect.objectContaining({ onProgress: expect.any(Function) }),
        );
        expect(wrapper.find('[data-test="upload-preview"]').attributes('src')).toBe('blob:preview');
        expect(wrapper.emitted('update:busy')?.at(-1)).toEqual([true]);
        expect(wrapper.find('[data-test="upload-progress"]').exists()).toBe(true);

        reportProgress(40);
        await flushPromises();
        expect(wrapper.text()).toContain('جارٍ الرفع… 40%');

        resolveUpload({ url: '/storage/covers/random.png', path: 'covers/random.png', mime: 'image/png', size: 1, name: 'cover.png' });
        await flushPromises();

        expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['covers/random.png']);
        expect(wrapper.emitted('update:busy')?.at(-1)).toEqual([false]);
        expect(wrapper.find('[data-test="upload-progress"]').exists()).toBe(false);

        wrapper.unmount();
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    });

    it('shows client validation errors without uploading', async () => {
        const wrapper = mountField();
        const huge = new File(['x'], 'huge.png', { type: 'image/png' });
        Object.defineProperty(huge, 'size', { value: 3 * 1024 * 1024 });

        await chooseFile(wrapper, huge);

        expect(mocks.upload).not.toHaveBeenCalled();
        expect(wrapper.find('[data-test="upload-error"]').text()).toContain('2 ميجابايت');
    });

    it('shows upload errors and keeps the current path', async () => {
        mocks.upload.mockRejectedValueOnce(new Error('تعذر رفع الملف.'));
        const wrapper = mountField({ modelValue: 'covers/current.png' });

        await chooseFile(wrapper, new File(['x'], 'new.png', { type: 'image/png' }));
        await flushPromises();

        expect(wrapper.find('[data-test="upload-error"]').text()).toBe('تعذر رفع الملف.');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        expect(wrapper.find('#cover_path').element).toHaveProperty('value', 'covers/current.png');
        expect(wrapper.emitted('update:busy')?.at(-1)).toEqual([false]);
    });

    it('keeps the path input editable for manual paths', async () => {
        const wrapper = mountField();

        await wrapper.find('#cover_path').setValue('covers/manual.png');

        expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['covers/manual.png']);
    });
});
