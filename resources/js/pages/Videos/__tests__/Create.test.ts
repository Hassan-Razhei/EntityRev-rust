// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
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
import VideosCreate from '../Create.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const options = {
    statuses: [{ value: 'draft', label: 'مسودة' }], transcription_statuses: [{ value: 'not_started', label: 'لم يبدأ' }],
    authors: [{ id: 'author-1', label: 'ابن سينا' }], categories: [{ id: 'category-1', label: 'فلسفة' }],
    books: [{ id: 'book-1', label: 'كتاب الشفاء' }], series: [{ id: 'series-1', label: 'سلسلة' }],
    audios: [{ id: 'audio-1', label: 'تسجيل' }], base_videos: [{ id: 'video-1', label: 'الفيديو الأصلي' }],
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => { const w = mount(VideosCreate, { props: options, global: { stubs: { AppLayout: AppLayoutStub } } }); wrappers.push(w); return w; };
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); mocks.post.mockReset(); mocks.patch.mockReset(); mocks.uploadResourceFile.mockReset(); mocks.forms.length = 0; document.body.innerHTML = ''; });
describe('Videos/Create form', () => {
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
        await wrapper.find('#title').setValue('المحاضرة الأولى');
        await wrapper.find('#copy_symbol').setValue('ج');
        await wrapper.find('form').trigger('submit');
        expect(mocks.post).toHaveBeenCalledWith(
            '/videos',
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
    it('submits transformed video fields', async () => {
        const wrapper = mountPage();
        await wrapper.find('#title').setValue('المحاضرة الأولى');
        await wrapper.find('#season_number').setValue('2');
        await wrapper.find('#episode_number').setValue('');
        await wrapper.find('#duration_ms').setValue('90000');
        await wrapper.find('#series_id').setValue('series-1');
        await wrapper.find('#base_video_id').setValue('video-1');
        await wrapper.find('#keep_priority').setValue('10');
        await wrapper.find('#animated_preview_path').setValue('previews/lecture.gif');
        await wrapper.find('#audio_id').setValue('');
        await wrapper.find('#book_id').setValue('book-1');
        await wrapper.find('#author_ids').setValue(['author-1']);
        await wrapper.find('#category_ids').setValue(['category-1']);
        await wrapper.find('form').trigger('submit');
        expect(mocks.post).toHaveBeenCalledWith('/videos', expect.objectContaining({
            title: 'المحاضرة الأولى', copy_symbol: '', season_number: 2, episode_number: null, duration_ms: 90000,
            series_id: 'series-1', base_video_id: 'video-1', keep_priority: 10,
            animated_preview_path: 'previews/lecture.gif', audio_id: null, book_id: 'book-1',
            author_ids: ['author-1'], category_ids: ['category-1'],
        }));
    });
    it('uploads a video file and sends its stored path', async () => {
        mocks.uploadResourceFile.mockResolvedValueOnce({ url: '/storage/videos/random.mp4', path: 'videos/random.mp4', mime: 'video/mp4', size: 10, name: 'lecture.mp4' });
        const wrapper = mountPage();
        const input = wrapper.find('#file_path_file');
        Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'lecture.mp4', { type: 'video/mp4' })], configurable: true });
        await input.trigger('change'); await flushPromises();
        expect(mocks.uploadResourceFile).toHaveBeenCalledWith('/uploads/videos', expect.any(File), expect.objectContaining({ onProgress: expect.any(Function) }));
        expect((wrapper.find('#file_path').element as HTMLInputElement).value).toBe('videos/random.mp4');
        await wrapper.find('#title').setValue('محاضرة مرفوعة');
        await wrapper.find('form').trigger('submit');
        expect(mocks.post).toHaveBeenCalledWith('/videos', expect.objectContaining({ file_path: 'videos/random.mp4' }));
    });
});
