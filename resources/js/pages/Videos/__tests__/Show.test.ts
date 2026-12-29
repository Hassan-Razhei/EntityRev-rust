// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const routerDelete = vi.hoisted(() => vi.fn());
const routerVisit = vi.hoisted(() => vi.fn());
const confirmMock = vi.hoisted(() => vi.fn());
const page = vi.hoisted(() => ({
    props: {
        auth: {
            user: { can: { access_studio: false, curate_metadata: true, soft_delete: true } },
        } as { user: { can: Record<string, boolean> } | null } | null,
    },
}));

vi.mock('@inertiajs/vue3', () => ({
    Link: {
        name: 'Link',
        props: ['href'],
        template: '<a :href="href"><slot /></a>',
    },
    usePage: () => page,
    router: { delete: routerDelete, visit: routerVisit },
}));

vi.mock('../../../composables/confirmDialog', () => ({
    confirmAction: confirmMock,
}));

import MediaPlayer from '../../../components/player/MediaPlayer.vue';
import { MEDIA_AUTOPLAY_STORAGE_KEY } from '../../../composables/mediaAutoplay';
import { describeEmbeddedPlayerOperations } from '../../../components/player/__tests__/embeddedPlayerSuite';
import VideosShow from '../Show.vue';

const makeVideo = (overrides: Record<string, unknown> = {}) => ({
    id: 'video-1',
    serial_number: 7,
    title: 'Lecture One',
    subtitle: 'Introduction',
    slug: 'lecture-one',
    status: 'published',
    is_restricted: false,
    is_featured: false,
    speaker: 'Ibn Sina',
    copy_symbol: null,
    duration_ms: 90_000,
    resolution: '1080p',
    width_pixels: 1920,
    height_pixels: 1080,
    format: 'MP4',
    video_codec: 'h264',
    audio_codec: 'aac',
    bitrate: 2000,
    recording_date: '2024-05-01',
    recording_hijri_year: 1445,
    recording_location: 'Damascus',
    recording_city: 'Damascus',
    recording_country: 'Syria',
    file_path: null,
    cover_path: null,
    thumbnail_path: null,
    stream_url: null,
    transcription_status: 'final',
    abstract_text: 'Abstract',
    description: 'Description',
    views_count: 10,
    plays_count: 5,
    authors: [],
    categories: [],
    book: null,
    series: null,
    audio: null,
    base_video: null,
    keep_priority: 1,
    animated_preview_path: null,
    folder: null,
    file_last_modified_at: null,
    ...overrides,
});

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };

const wrappers: Array<{ unmount: () => void }> = [];

const makeEventRecording = (overrides: Record<string, unknown> = {}) => ({
    id: 'video-2',
    slug: 'video-two',
    title: 'Second Recording',
    subtitle: null,
    copy_symbol: '002',
    stream_url: 'https://cdn.example.test/second.mp4',
    file_path: null,
    cover_path: null,
    duration_ms: 30_000,
    format: 'MP4',
    channels: null,
    sample_rate: null,
    ...overrides,
});

const mountPage = (video = makeVideo(), eventRecordings: unknown[] = []) => {
    const wrapper = mount(VideosShow, {
        props: { video: video as never, event_recordings: eventRecordings as never },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

const detailValue = (wrapper: ReturnType<typeof mountPage>, label: string): string | undefined => {
    const term = wrapper.findAll('dt').find((element) => element.text() === label);

    return term?.element.nextElementSibling?.textContent?.trim();
};

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    routerDelete.mockReset();
    routerVisit.mockReset();
    sessionStorage.clear();
    confirmMock.mockReset();
    page.props.auth = { user: { can: { access_studio: false, curate_metadata: true, soft_delete: true } } };
    document.body.innerHTML = '';
});

describe('Videos/Show details', () => {
    it('displays the recording copy symbol and falls back to a dash when missing', () => {
        const withSymbol = mountPage(makeVideo({ copy_symbol: 'ج-1' }));
        expect(detailValue(withSymbol, 'رمز التسجيل')).toBe('ج-1');

        const withoutSymbol = mountPage(makeVideo({ copy_symbol: null }));
        expect(detailValue(withoutSymbol, 'رمز التسجيل')).toBe('—');
    });
});

describe('Videos/Show player integration', () => {
    it('mounts the embedded video player with the resolved stream URL', () => {
        const wrapper = mountPage(
            makeVideo({
                stream_url: 'https://cdn.example.test/lecture.mp4',
                file_path: 'videos/lecture.mp4',
                copy_symbol: 'د-2',
            }),
        );
        const player = wrapper.findComponent(MediaPlayer);
        const video = wrapper.find('video');

        expect(player.exists()).toBe(true);
        expect(player.props()).toMatchObject({
            src: 'https://cdn.example.test/lecture.mp4',
            title: 'Lecture One',
            subtitle: 'Introduction',
            copySymbol: 'د-2',
            type: 'video',
            embedded: true,
            canManageSegments: false,
            durationHint: 90,
            formatLabel: 'MP4',
        });
        expect(video.exists()).toBe(true);
        expect(video.attributes('src')).toBe('https://cdn.example.test/lecture.mp4');
        expect(wrapper.text()).not.toContain('لا يوجد ملف مرئي مرتبط بهذه المرئية.');
    });

    it('passes event recordings and the current recording id to the player', () => {
        const wrapper = mountPage(
            makeVideo({
                id: 'video-1',
                stream_url: 'https://cdn.example.test/lecture.mp4',
                copy_symbol: '001',
            }),
            [
                makeEventRecording({
                    id: 'video-1',
                    slug: 'video-one',
                    copy_symbol: '001',
                    title: 'Lecture One',
                    subtitle: 'Introduction',
                    stream_url: 'https://cdn.example.test/lecture.mp4',
                    duration_ms: 90_000,
                }),
                makeEventRecording(),
            ],
        );
        const player = wrapper.findComponent(MediaPlayer);

        expect(player.props('recordingId')).toBe('video-1');
        expect(player.props('eventRecordings')).toEqual([
            expect.objectContaining({
                id: 'video-1',
                copy_symbol: '001',
                title: 'Lecture One',
                stream_url: 'https://cdn.example.test/lecture.mp4',
            }),
            expect.objectContaining({
                id: 'video-2',
                copy_symbol: '002',
                stream_url: 'https://cdn.example.test/second.mp4',
            }),
        ]);
    });

    it('navigates to the selected recording and schedules autoplay', async () => {
        const wrapper = mountPage(
            makeVideo({ id: 'video-1', stream_url: 'https://cdn.example.test/lecture.mp4', copy_symbol: '001' }),
            [
                makeEventRecording({
                    id: 'video-1',
                    slug: 'video-one',
                    copy_symbol: '001',
                    stream_url: 'https://cdn.example.test/lecture.mp4',
                }),
                makeEventRecording(),
            ],
        );

        await wrapper.findAll('.recording-chip')[1]?.trigger('click');

        expect(routerVisit).toHaveBeenCalledWith('/videos/video-2');
        expect(sessionStorage.getItem(MEDIA_AUTOPLAY_STORAGE_KEY)).toBe('video-2');
    });

    it('builds the encoded video stream route from the file path', () => {
        const wrapper = mountPage(makeVideo({ file_path: 'videos/lecture one.mp4' }));

        expect(wrapper.findComponent(MediaPlayer).props('src')).toBe('/stream/video/videos/lecture%20one.mp4');
        expect(wrapper.find('video').attributes('src')).toBe('/stream/video/videos/lecture%20one.mp4');
    });

    it('shows the explicit unavailable message instead of a player without a source', () => {
        const wrapper = mountPage(makeVideo({ stream_url: null, file_path: null }));

        expect(wrapper.findComponent(MediaPlayer).exists()).toBe(false);
        expect(wrapper.find('video').exists()).toBe(false);
        expect(wrapper.text()).toContain('لا يوجد ملف مرئي مرتبط بهذه المرئية.');
    });

    it('passes the encoded cover poster to the embedded player', () => {
        const wrapper = mountPage(
            makeVideo({
                stream_url: 'https://cdn.example.test/lecture.mp4',
                cover_path: 'covers/lecture one.jpg',
                thumbnail_path: 'thumbs/lecture.jpg',
            }),
        );

        expect(wrapper.findComponent(MediaPlayer).props('poster')).toBe('/stream/image/covers/lecture%20one.jpg');
        expect(wrapper.find('video').attributes('poster')).toBe('/stream/image/covers/lecture%20one.jpg');
    });

    it('falls back to the thumbnail poster when the cover is missing', () => {
        const wrapper = mountPage(
            makeVideo({
                stream_url: 'https://cdn.example.test/lecture.mp4',
                cover_path: null,
                thumbnail_path: 'thumbs/lecture one.jpg',
            }),
        );

        expect(wrapper.findComponent(MediaPlayer).props('poster')).toBe('/stream/image/thumbs/lecture%20one.jpg');
    });

    it('passes a null poster when the video has neither cover nor thumbnail', () => {
        const wrapper = mountPage(
            makeVideo({
                stream_url: 'https://cdn.example.test/lecture.mp4',
                cover_path: null,
                thumbnail_path: null,
            }),
        );

        expect(wrapper.findComponent(MediaPlayer).props('poster')).toBeNull();
        expect(wrapper.find('video').attributes('poster')).toBeUndefined();
    });

    it('shows the Studio link only when the user can access the Studio', () => {
        const wrapper = mountPage();
        const studioLabel = 'تحرير في الأستوديو';

        expect(wrapper.findAll('a').some((link) => link.text() === studioLabel)).toBe(false);

        page.props.auth = { user: { can: { access_studio: true, curate_metadata: true, soft_delete: true } } };
        const permitted = mountPage();

        expect(permitted.text()).toContain(studioLabel);
        const studioLink = permitted.findAll('a').find((link) => link.text() === studioLabel);
        expect(studioLink?.attributes('href')).toBe('/studio/video/lecture-one');
        expect(permitted.findAll('a').some((link) => link.text() === 'قراءة')).toBe(true);
        expect(permitted.findAll('a').some((link) => link.text() === 'تعديل')).toBe(true);
    });

    it('hides the Studio link for guests and users without Studio access', () => {
        page.props.auth = { user: null };
        expect(mountPage().text()).not.toContain('تحرير في الأستوديو');

        page.props.auth = { user: { can: { access_studio: false, curate_metadata: true, soft_delete: true } } };
        expect(mountPage().text()).not.toContain('تحرير في الأستوديو');
    });

    it('shows provenance metadata and the original recording link', () => {
        const wrapper = mountPage(
            makeVideo({
                base_video: { id: 'video-base', title: 'الفيديو الأصلي' },
                keep_priority: 6,
                animated_preview_path: 'previews/lecture.gif',
                folder: 'imports/videos/lecture',
                file_last_modified_at: '2026-12-01 10:00:00+00',
            }),
        );

        const baseLink = wrapper.find('a[href="/videos/video-base"]');
        expect(baseLink.exists()).toBe(true);
        expect(baseLink.text()).toBe('الفيديو الأصلي');
        expect(wrapper.text()).toContain('أولوية البقاء');
        expect(wrapper.text()).toContain('6');
        expect(wrapper.text()).toContain('previews/lecture.gif');
        expect(wrapper.text()).toContain('imports/videos/lecture');
        expect(wrapper.text()).toContain('2026-12-01 10:00:00+00');
    });

    it('deletes the video only after confirmation', async () => {
        confirmMock.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const deleteButton = wrapper.findAll('button').find((button) => button.text() === 'حذف')!;

        await deleteButton.trigger('click');
        await flushPromises();

        expect(confirmMock).toHaveBeenCalledWith({
            title: 'تأكيد الحذف',
            message: 'هل تريد حذف المرئية «Lecture One»؟',
            confirmLabel: 'حذف',
            cancelLabel: 'إلغاء',
        });
        expect(routerDelete).toHaveBeenCalledWith('/videos/video-1');
    });

    it('does not delete when confirmation is refused', async () => {
        confirmMock.mockResolvedValueOnce(false);
        const wrapper = mountPage();
        const deleteButton = wrapper.findAll('button').find((button) => button.text() === 'حذف')!;

        await deleteButton.trigger('click');
        await flushPromises();

        expect(confirmMock).toHaveBeenCalledTimes(1);
        expect(routerDelete).not.toHaveBeenCalled();
    });
});

describeEmbeddedPlayerOperations({
    description: 'Videos/Show embedded player operations',
    mediaTag: 'video',
    mountHost: () => mountPage(makeVideo({ file_path: 'videos/lecture one.mp4' })),
});
