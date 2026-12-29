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
import { MEDIA_AUTOPLAY_STORAGE_KEY, scheduleMediaAutoplay } from '../../../composables/mediaAutoplay';
import { describeEmbeddedPlayerOperations } from '../../../components/player/__tests__/embeddedPlayerSuite';
import AudiosShow from '../Show.vue';

const makeAudio = (overrides: Record<string, unknown> = {}) => ({
    id: 'audio-1',
    serial_number: 12,
    title: 'Lesson One',
    subtitle: 'Introduction',
    slug: 'lesson-one',
    status: 'published',
    is_restricted: false,
    is_featured: false,
    speaker: 'Ibn Sina',
    copy_symbol: null,
    duration_ms: 65_000,
    format: 'MP3',
    bitrate: 128,
    sample_rate: 44100,
    channels: 'Stereo',
    recording_date: '2024-05-01',
    recording_hijri_year: 1445,
    recording_location: 'Damascus',
    recording_city: 'Damascus',
    recording_country: 'Syria',
    file_path: null,
    cover_path: null,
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
    base_audio: null,
    keep_priority: 1,
    folder: null,
    file_last_modified_at: null,
    ...overrides,
});

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };

const wrappers: Array<{ unmount: () => void }> = [];

const makeEventRecording = (overrides: Record<string, unknown> = {}) => ({
    id: 'audio-2',
    slug: 'audio-two',
    title: 'Second Recording',
    subtitle: null,
    copy_symbol: '002',
    stream_url: 'https://cdn.example.test/second.mp3',
    file_path: null,
    cover_path: null,
    duration_ms: 30_000,
    format: 'MP3',
    channels: 'Mono',
    sample_rate: 44_100,
    ...overrides,
});

const mountPage = (audio = makeAudio(), eventRecordings: unknown[] = []) => {
    const wrapper = mount(AudiosShow, {
        props: { audio: audio as never, event_recordings: eventRecordings as never },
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

describe('Audios/Show details', () => {
    it('displays the recording copy symbol and falls back to a dash when missing', () => {
        const withSymbol = mountPage(makeAudio({ copy_symbol: 'ج-1' }));
        expect(detailValue(withSymbol, 'رمز التسجيل')).toBe('ج-1');

        const withoutSymbol = mountPage(makeAudio({ copy_symbol: null }));
        expect(detailValue(withoutSymbol, 'رمز التسجيل')).toBe('—');
    });
});

describe('Audios/Show player integration', () => {
    it('mounts the embedded audio player with the resolved stream URL', () => {
        const wrapper = mountPage(
            makeAudio({
                stream_url: 'https://cdn.example.test/lecture.mp3',
                file_path: 'audio/lesson.mp3',
                copy_symbol: 'ج-1',
            }),
        );
        const player = wrapper.findComponent(MediaPlayer);
        const audio = wrapper.find('audio');

        expect(player.exists()).toBe(true);
        expect(player.props()).toMatchObject({
            src: 'https://cdn.example.test/lecture.mp3',
            title: 'Lesson One',
            subtitle: 'Introduction',
            copySymbol: 'ج-1',
            type: 'audio',
            embedded: true,
            canManageSegments: false,
            durationHint: 65,
            formatLabel: 'MP3',
            channelsLabel: 'Stereo',
            sampleRateLabel: '44100 Hz',
        });
        expect(audio.exists()).toBe(true);
        expect(audio.attributes('src')).toBe('https://cdn.example.test/lecture.mp3');
        expect(wrapper.text()).not.toContain('لا يوجد ملف صوتي مرتبط بهذا التسجيل.');
    });

    it('passes event recordings and the current recording id to the player', () => {
        const wrapper = mountPage(
            makeAudio({
                id: 'audio-1',
                stream_url: 'https://cdn.example.test/lecture.mp3',
                copy_symbol: '001',
            }),
            [
                makeEventRecording({
                    id: 'audio-1',
                    slug: 'audio-one',
                    copy_symbol: '001',
                    title: 'Lesson One',
                    subtitle: 'Introduction',
                    stream_url: 'https://cdn.example.test/lecture.mp3',
                    duration_ms: 65_000,
                    channels: 'Stereo',
                    sample_rate: 44_100,
                }),
                makeEventRecording(),
            ],
        );
        const player = wrapper.findComponent(MediaPlayer);

        expect(player.props('recordingId')).toBe('audio-1');
        expect(player.props('eventRecordings')).toEqual([
            expect.objectContaining({
                id: 'audio-1',
                copy_symbol: '001',
                title: 'Lesson One',
                stream_url: 'https://cdn.example.test/lecture.mp3',
            }),
            expect.objectContaining({
                id: 'audio-2',
                copy_symbol: '002',
                stream_url: 'https://cdn.example.test/second.mp3',
            }),
        ]);
    });

    it('keeps the player available when another event recording has a source', () => {
        const wrapper = mountPage(makeAudio({ file_path: null, stream_url: null, copy_symbol: '001' }), [
            makeEventRecording(),
        ]);

        expect(wrapper.findComponent(MediaPlayer).exists()).toBe(true);
        expect(wrapper.findComponent(MediaPlayer).props('src')).toBeNull();
    });

    it('shows the player switcher when the event has multiple copies even without a source', () => {
        const wrapper = mountPage(makeAudio({ file_path: null, stream_url: null, copy_symbol: '001' }), [
            makeEventRecording({ id: 'audio-1', copy_symbol: '001', stream_url: null, file_path: null }),
            makeEventRecording({ stream_url: null, file_path: null }),
        ]);

        expect(wrapper.findComponent(MediaPlayer).exists()).toBe(true);
        expect(wrapper.findComponent(MediaPlayer).props('src')).toBeNull();
        expect(wrapper.findComponent(MediaPlayer).props('eventRecordings')).toHaveLength(2);
    });

    it('navigates to the selected recording and schedules autoplay', async () => {
        const wrapper = mountPage(
            makeAudio({ id: 'audio-1', stream_url: 'https://cdn.example.test/lecture.mp3', copy_symbol: '001' }),
            [
                makeEventRecording({
                    id: 'audio-1',
                    slug: 'audio-one',
                    copy_symbol: '001',
                    stream_url: 'https://cdn.example.test/lecture.mp3',
                }),
                makeEventRecording(),
            ],
        );

        await wrapper.findAll('.recording-chip')[1]?.trigger('click');

        expect(routerVisit).toHaveBeenCalledWith('/audios/audio-2');
        expect(sessionStorage.getItem(MEDIA_AUTOPLAY_STORAGE_KEY)).toBe('audio-2');
    });

    it('consumes a scheduled autoplay for the page recording on mount', () => {
        scheduleMediaAutoplay('audio-1');
        const wrapper = mountPage(
            makeAudio({ id: 'audio-1', stream_url: 'https://cdn.example.test/lecture.mp3', copy_symbol: '001' }),
            [
                makeEventRecording({
                    id: 'audio-1',
                    slug: 'audio-one',
                    copy_symbol: '001',
                    stream_url: 'https://cdn.example.test/lecture.mp3',
                }),
            ],
        );

        expect(wrapper.findComponent(MediaPlayer).props('autoplay')).toBe(true);
        expect(sessionStorage.getItem(MEDIA_AUTOPLAY_STORAGE_KEY)).toBeNull();
    });

    it('builds the encoded audio stream route from the file path', () => {
        const wrapper = mountPage(makeAudio({ file_path: 'audio/lesson one.mp3' }));

        expect(wrapper.findComponent(MediaPlayer).props('src')).toBe('/stream/audio/audio/lesson%20one.mp3');
        expect(wrapper.find('audio').attributes('src')).toBe('/stream/audio/audio/lesson%20one.mp3');
    });

    it('shows the explicit unavailable message instead of a player without a source', () => {
        const wrapper = mountPage(makeAudio({ stream_url: null, file_path: null }));

        expect(wrapper.findComponent(MediaPlayer).exists()).toBe(false);
        expect(wrapper.find('audio').exists()).toBe(false);
        expect(wrapper.text()).toContain('لا يوجد ملف صوتي مرتبط بهذا التسجيل.');
    });

    it('passes the encoded cover poster to the embedded player', () => {
        const wrapper = mountPage(
            makeAudio({
                stream_url: 'https://cdn.example.test/lecture.mp3',
                cover_path: 'covers/lesson one.jpg',
            }),
        );

        expect(wrapper.findComponent(MediaPlayer).props('poster')).toBe('/stream/image/covers/lesson%20one.jpg');
    });

    it('passes a null poster when the audio has no cover', () => {
        const wrapper = mountPage(makeAudio({ stream_url: 'https://cdn.example.test/lecture.mp3', cover_path: null }));

        expect(wrapper.findComponent(MediaPlayer).props('poster')).toBeNull();
    });

    it('shows the Studio link only when the user can access the Studio', () => {
        const wrapper = mountPage();
        const studioLabel = 'تحرير في الأستوديو';

        expect(wrapper.findAll('a').some((link) => link.text() === studioLabel)).toBe(false);

        page.props.auth = { user: { can: { access_studio: true, curate_metadata: true, soft_delete: true } } };
        const permitted = mountPage();

        expect(permitted.text()).toContain(studioLabel);
        const studioLink = permitted.findAll('a').find((link) => link.text() === studioLabel);
        expect(studioLink?.attributes('href')).toBe('/studio/audio/lesson-one');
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
            makeAudio({
                base_audio: { id: 'audio-base', title: 'التسجيل الأصلي' },
                keep_priority: 7,
                folder: 'imports/audio/lesson',
                file_last_modified_at: '2026-12-01 10:00:00+00',
            }),
        );

        const baseLink = wrapper.find('a[href="/audios/audio-base"]');
        expect(baseLink.exists()).toBe(true);
        expect(baseLink.text()).toBe('التسجيل الأصلي');
        expect(wrapper.text()).toContain('أولوية البقاء');
        expect(wrapper.text()).toContain('7');
        expect(wrapper.text()).toContain('imports/audio/lesson');
        expect(wrapper.text()).toContain('2026-12-01 10:00:00+00');
    });

    it('deletes the audio only after confirmation', async () => {
        confirmMock.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const deleteButton = wrapper.findAll('button').find((button) => button.text() === 'حذف')!;

        await deleteButton.trigger('click');
        await flushPromises();

        expect(confirmMock).toHaveBeenCalledWith({
            title: 'تأكيد الحذف',
            message: 'هل تريد حذف التسجيل «Lesson One»؟',
            confirmLabel: 'حذف',
            cancelLabel: 'إلغاء',
        });
        expect(routerDelete).toHaveBeenCalledWith('/audios/audio-1');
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
    description: 'Audios/Show embedded player operations',
    mediaTag: 'audio',
    mountHost: () => mountPage(makeAudio({ file_path: 'audio/lesson one.mp3' })),
});
