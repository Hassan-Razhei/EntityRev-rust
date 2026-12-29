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
import VideosEdit from '../Edit.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const makeVideo = (overrides: Record<string, unknown> = {}) => ({
    id: 'video-1', title: 'المحاضرة الأولى', subtitle: 'مقدمة', event_code: 'VD-1', copy_symbol: 'ج', status: 'published', is_restricted: false,
    content_type: 'lecture', speaker: 'ابن سينا', series_id: 'series-1', base_video_id: 'video-2', keep_priority: 4,
    animated_preview_path: 'previews/old.gif', folder: 'imports/videos/lecture',
    file_last_modified_at: '2026-12-01T10:00:00Z', season_number: 2, episode_number: 4,
    event_name: 'ندوة', recording_date: '2024-05-01', recording_hijri_year: 1445, recording_location: 'دمشق',
    recording_city: 'دمشق', recording_country: 'سوريا', duration_ms: 90000, resolution: '1080p', width_pixels: 1920,
    height_pixels: 1080, format: 'mp4', video_codec: 'h264', audio_codec: 'aac', bitrate: 2000, stream_url: null,
    file_path: 'videos/lecture.mp4', cover_path: 'covers/lecture.jpg', thumbnail_path: 'thumbs/lecture.jpg',
    transcription_status: 'final', audio_id: 'audio-1', book_id: 'book-1', abstract_text: 'ملخص', description: 'وصف',
    is_featured: true, authors: [{ id: 'author-1' }], categories: [{ id: 'category-1' }], ...overrides,
});
const options = {
    statuses: [{ value: 'published', label: 'منشور' }], transcription_statuses: [{ value: 'final', label: 'مكتمل' }],
    authors: [{ id: 'author-1', label: 'ابن سينا' }], categories: [{ id: 'category-1', label: 'فلسفة' }],
    books: [{ id: 'book-1', label: 'كتاب الشفاء' }], series: [{ id: 'series-1', label: 'سلسلة' }],
    audios: [{ id: 'audio-1', label: 'تسجيل' }], base_videos: [{ id: 'video-2', label: 'الفيديو الأصلي' }],
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = (video = makeVideo()) => { const w = mount(VideosEdit, { props: { video, ...options }, global: { stubs: { AppLayout: AppLayoutStub } } }); wrappers.push(w); return w; };
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); mocks.post.mockReset(); mocks.patch.mockReset(); mocks.uploadResourceFile.mockReset(); mocks.forms.length = 0; document.body.innerHTML = ''; });
describe('Videos/Edit form', () => {
    it('fills video fields and patches transformed data', async () => {
        const wrapper = mountPage();
        expect((wrapper.find('#title').element as HTMLInputElement).value).toBe('المحاضرة الأولى');
        expect((wrapper.find('#file_path').element as HTMLInputElement).value).toBe('videos/lecture.mp4');
        expect((wrapper.find('#keep_priority').element as HTMLInputElement).value).toBe('4');
        expect((wrapper.find('#copy_symbol').element as HTMLInputElement).value).toBe('ج');
        await wrapper.find('#title').setValue('المحاضرة الثانية');
        await wrapper.find('#copy_symbol').setValue('د');
        await wrapper.find('#season_number').setValue('');
        await wrapper.find('#series_id').setValue('');
        await wrapper.find('#base_video_id').setValue('');
        await wrapper.find('#keep_priority').setValue('8');
        await wrapper.find('#animated_preview_path').setValue('previews/updated.gif');
        await wrapper.find('form').trigger('submit');
        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith('/videos/video-1', expect.objectContaining({
            title: 'المحاضرة الثانية', copy_symbol: 'د', season_number: null, series_id: null, base_video_id: null,
            keep_priority: 8, animated_preview_path: 'previews/updated.gif', duration_ms: 90000,
            file_path: 'videos/lecture.mp4', cover_path: 'covers/lecture.jpg', thumbnail_path: 'thumbs/lecture.jpg',
            audio_id: 'audio-1', book_id: 'book-1', author_ids: ['author-1'], category_ids: ['category-1'],
        }));
    });

    it('initializes a null copy symbol as empty, shows the missing event hint and validation errors', async () => {
        const wrapper = mountPage(makeVideo({ event_code: '', copy_symbol: null }));
        expect((wrapper.find('#copy_symbol').element as HTMLInputElement).value).toBe('');
        expect(wrapper.text()).toContain('أدخل رمز الحدث أولًا؛ الرمز بلا مجموعة قد يفقد معناه.');
        mocks.forms[0]!.errors.copy_symbol = 'رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.';
        await nextTick();
        expect(wrapper.text()).toContain('رمز التسجيل مستخدم مسبقًا داخل نفس الحدث.');
    });
});
