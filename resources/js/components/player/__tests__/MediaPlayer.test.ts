// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useMediaStore } from '../../../composables/mediaStore';
import MediaPlayer from '../MediaPlayer.vue';

const store = () => useMediaStore();

const resetStore = () => {
    const media = store();
    media.cancelDrag();
    media.cancelResize();
    media.isDocked = false;
    media.isIntegrated = false;
    media.isMaximized = false;
    media.isPlaylistOpen = false;
    media.isOpen = true;
    media.isCollapsed = false;
    media.sizeMode = 'standard';
    media.windowPos = { left: 343, top: 150 };
    media.dimensions = { width: 500, height: 480 };
    media.currentMedia = null;
    media.segments = [];
    media.activeSegmentSlug = null;
    media.type = 'video';
    media.currentTime = 0;
    media.mediaDuration = 0;
    media.seekRequest = { time: 0, showGuide: false };
};

interface FakeMedia {
    currentTime: number;
    duration: number;
    paused: boolean;
    volume: number;
    muted: boolean;
    playbackRate: number;
    readyState: number;
    seekable: { length: number; start: (index: number) => number; end: (index: number) => number };
    buffered: { length: number; end: (index: number) => number };
    play: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    addEventListener: ReturnType<typeof vi.fn>;
    removeEventListener: ReturnType<typeof vi.fn>;
    dispatch: (event: string) => void;
}

const createFakeMedia = (overrides: Partial<FakeMedia> = {}): FakeMedia => {
    const listeners = new Map<string, Set<EventListener>>();

    const element = {
        currentTime: 0,
        duration: 120,
        paused: true,
        volume: 0.8,
        muted: false,
        playbackRate: 1,
        readyState: 4,
        seekable: { length: 1, start: () => 0, end: () => 120 },
        buffered: { length: 0, end: () => 0 },
        play: vi.fn(() => {
            element.paused = false;
        }),
        pause: vi.fn(() => {
            element.paused = true;
        }),
        addEventListener: vi.fn((event: string, handler: EventListener) => {
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event)!.add(handler);
        }),
        removeEventListener: vi.fn((event: string, handler: EventListener) => {
            listeners.get(event)?.delete(handler);
        }),
        dispatch: (event: string) => {
            for (const handler of [...(listeners.get(event) ?? [])]) {
                handler(new Event(event));
            }
        },
        ...overrides,
    } as FakeMedia;

    return element;
};

const makeVideoScreenStub = (media: FakeMedia) =>
    defineComponent({
        name: 'VideoScreen',
        props: [
            'src',
            'poster',
            'type',
            'isPlaying',
            'title',
            'currentTime',
            'duration',
            'formatLabel',
            'channelsLabel',
            'sampleRateLabel',
        ],
        emits: ['click'],
        setup(_, { expose }) {
            expose({ mediaRef: media });

            return () => h('div', { 'data-test': 'video-screen' });
        },
    });

const PlayerHeaderStub = defineComponent({
    name: 'PlayerHeader',
    props: [
        'title',
        'subtitle',
        'copySymbol',
        'recordings',
        'activeRecordingId',
        'isDocked',
        'isIntegrated',
        'isCollapsed',
        'sizeMode',
        'embedded',
        'formatLabel',
    ],
    emits: ['start-drag', 'toggle-dock', 'cycle-size', 'toggle-collapse', 'close', 'select-recording'],
    template: `
        <div data-test="header">
            <button data-test="header-drag" @click="$emit('start-drag', dragEvent)">drag</button>
            <button data-test="header-drag-control" @click="$emit('start-drag', controlEvent)">drag-control</button>
            <button data-test="header-dock" @click="$emit('toggle-dock')">dock</button>
            <button data-test="header-cycle" @click="$emit('cycle-size')">size</button>
            <button data-test="header-collapse" @click="$emit('toggle-collapse')">collapse</button>
            <button data-test="header-close" @click="$emit('close')">close</button>
        </div>
    `,
    data: () => ({
        dragEvent: { target: { closest: () => null } },
        controlEvent: { target: { closest: () => ({}) } },
    }),
});

const PlayerControlsStub = defineComponent({
    name: 'PlayerControls',
    props: [
        'isPlaying',
        'currentTime',
        'duration',
        'volume',
        'playbackRate',
        'loopRange',
        'segments',
        'activeSegmentSlug',
        'isPlaylistOpen',
        'isOpen',
        'isCollapsed',
        'showPlaylist',
    ],
    emits: [
        'toggle-play',
        'seek',
        'update:volume',
        'set-playback-rate',
        'toggle-loop',
        'toggle-playlist',
        'toggle-fullscreen',
        'add-segment',
        'segment-change',
    ],
    template: `
        <div data-test="controls">
            <button data-test="controls-play" @click="$emit('toggle-play')">play</button>
            <button data-test="controls-seek" @click="$emit('seek', 12)">seek</button>
            <button data-test="controls-volume" @click="$emit('update:volume', 0.25)">volume</button>
            <button data-test="controls-rate" @click="$emit('set-playback-rate', 1.5)">rate</button>
            <button data-test="controls-loop" @click="$emit('toggle-loop')">loop</button>
            <button data-test="controls-playlist" @click="$emit('toggle-playlist')">playlist</button>
            <button data-test="controls-fullscreen" @click="$emit('toggle-fullscreen')">fullscreen</button>
            <button data-test="controls-add" @click="$emit('add-segment')">add</button>
            <button data-test="controls-select" @click="$emit('segment-change', segments[0])">select</button>
        </div>
    `,
});

const PlayerPlaylistStub = defineComponent({
    name: 'PlayerPlaylist',
    props: ['title', 'segments', 'activeSlug', 'currentTime', 'duration', 'canManageSegments'],
    emits: ['close', 'select', 'add', 'commit-add', 'delete', 'update', 'navigate-full'],
    template: `
        <div data-test="playlist">
            <button data-test="playlist-close" @click="$emit('close')">close</button>
            <button data-test="playlist-select" @click="$emit('select', segments[1])">select</button>
            <button data-test="playlist-add" @click="$emit('add')">add</button>
            <button data-test="playlist-commit" @click="$emit('commit-add', { start: 5, title: 'New' })">commit</button>
            <button data-test="playlist-delete" @click="$emit('delete', segments[1])">delete</button>
            <button data-test="playlist-update" @click="$emit('update', segments[1])">update</button>
            <button data-test="playlist-navigate-full" @click="$emit('navigate-full')">full</button>
        </div>
    `,
});

const TeleportStub = defineComponent({
    name: 'Teleport',
    props: ['to', 'disabled'],
    setup(_, { slots }) {
        return () => slots.default?.();
    },
});

const ResizeHandlesStub = defineComponent({
    name: 'ResizeHandles',
    emits: ['start-resize'],
    template:
        '<button data-test="resize-handles" @click="$emit(\'start-resize\', resizeEvent, \'se\')">resize</button>',
    data: () => ({ resizeEvent: { clientX: 1 } }),
});

const wrappers: VueWrapper[] = [];

const mountPlayer = (props: Record<string, unknown> = {}, media = createFakeMedia()) => {
    const wrapper = mount(MediaPlayer, {
        attachTo: document.body,
        props: {
            src: '/media/audio.mp3',
            title: 'Audio',
            type: 'audio',
            poster: '/cover.jpg',
            segments: [
                { id: 'seg-1', slug: 'one', title: 'One', start: 10, end: 20 },
                { id: 'seg-2', slug: 'two', title: 'Two', start: 30, end: 40 },
            ],
            ...props,
        },
        global: {
            stubs: {
                Teleport: TeleportStub,
                PlayerHeader: PlayerHeaderStub,
                PlayerControls: PlayerControlsStub,
                PlayerPlaylist: PlayerPlaylistStub,
                VideoScreen: makeVideoScreenStub(media),
                ResizeHandles: ResizeHandlesStub,
            },
        },
    });
    wrappers.push(wrapper);

    return { wrapper, media };
};

const rect = (left: number, top: number) =>
    ({
        left,
        top,
        width: 500,
        height: 300,
        right: left + 500,
        bottom: top + 300,
        x: left,
        y: top,
        toJSON: () => ({}),
    }) as DOMRect;

beforeEach(() => {
    resetStore();
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    resetStore();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    delete (document as { fullscreenElement?: unknown }).fullscreenElement;
    delete (document as { exitFullscreen?: unknown }).exitFullscreen;
});

describe('MediaPlayer window sizing and layout', () => {
    it('sizes a floating audio or video player on mount and resets its position', async () => {
        store().isDocked = true;
        store().isIntegrated = true;
        store().dimensions = { width: 640, height: 360 };

        mountPlayer({ type: 'audio' });
        await nextTick();

        expect(store().isDocked).toBe(false);
        expect(store().isIntegrated).toBe(false);
        expect(store().dimensions).toEqual({ width: 640, height: 240 });
        expect(store().windowPos).toEqual({ left: 20, top: 130 });

        store().dimensions = { width: 500, height: 240 };
        mountPlayer({ type: 'video' });
        await nextTick();

        expect(store().dimensions).toEqual({ width: 500, height: 480 });
    });

    it('does not touch the store layout when embedded', async () => {
        store().setDockMode(true, true);
        store().dimensions = { width: 640, height: 360 };
        store().windowPos = { left: 50, top: 60 };

        mountPlayer({ embedded: true });

        expect(store().isDocked).toBe(true);
        expect(store().isIntegrated).toBe(true);
        expect(store().dimensions).toEqual({ width: 640, height: 360 });
        expect(store().windowPos).toEqual({ left: 50, top: 60 });
    });

    it('applies floating, docked, integrated and full window classes and styles', async () => {
        store().dimensions = { width: 500, height: 240 };
        store().windowPos = { left: 30, top: 40 };
        const { wrapper } = mountPlayer();
        const root = () => wrapper.find('.pot-window-v2');

        expect(root().classes()).toContain('fixed');
        expect(root().classes()).toContain('z-[90]');
        expect((root().element as HTMLElement).style.width).toBe('500px');
        expect((root().element as HTMLElement).style.height).toBe('240px');
        expect((root().element as HTMLElement).style.left).toBe('30px');
        expect((root().element as HTMLElement).style.top).toBe('40px');

        store().setDockMode(true, false);
        await nextTick();
        expect(root().classes()).toContain('relative');
        expect(root().classes()).toContain('z-50');
        expect(root().classes()).not.toContain('fixed');
        expect((root().element as HTMLElement).style.left).toBe('');

        store().setDockMode(false, true);
        await nextTick();
        expect(root().classes()).toContain('relative');
        expect(wrapper.findComponent(PlayerHeaderStub).props('isIntegrated')).toBe(true);

        store().setDockMode(false, false);
        store().sizeMode = 'full';
        await nextTick();
        expect(root().classes()).toContain('maximized');
        expect(root().classes()).toContain('z-[999999]');
        expect((root().element as HTMLElement).style.width).toBe('100vw');
        expect((root().element as HTMLElement).style.height).toBe('calc(100vh - 48px)');
    });

    it('sizes mini, theater and collapsed windows', async () => {
        const { wrapper } = mountPlayer();
        const root = () => wrapper.find('.pot-window-v2');
        const style = () => (root().element as HTMLElement).style;

        store().sizeMode = 'mini';
        await nextTick();
        expect(root().classes()).toContain('mode-mini');
        expect(style().width).toBe('320px');
        expect(style().height).toBe('180px');

        store().sizeMode = 'theater';
        await nextTick();
        expect(root().classes()).toContain('mode-theater');
        expect(style().width).toBe('800px');

        store().setDockMode(true, false);
        await nextTick();
        expect(style().width).toBe('100%');

        store().setDockMode(false, false);
        store().sizeMode = 'standard';
        store().isCollapsed = true;
        await nextTick();
        expect(style().height).toBe('86px');
        expect(wrapper.find('[data-test="video-screen"]').attributes('style')).toContain('display: none');
    });
});

describe('MediaPlayer source and child wiring', () => {
    it('shows an explicit unavailable state when there is no source', async () => {
        const { wrapper } = mountPlayer({ src: null });

        const status = wrapper.find('[role="status"]');
        expect(status.exists()).toBe(true);
        expect(status.text()).toContain('الوسائط غير متاحة');

        store().isCollapsed = true;
        await nextTick();
        expect(wrapper.find('[role="status"]').exists()).toBe(false);

        store().isCollapsed = false;
        await nextTick();
        await wrapper.setProps({ src: '/stream/audio/ok.mp3' });
        expect(wrapper.find('[role="status"]').exists()).toBe(false);
    });

    it('emits the selected event recording target for navigation and marks the current recording', async () => {
        const media = createFakeMedia({ duration: Number.NaN });
        const base = {
            slug: 'recording',
            cover_path: '/current.jpg',
            duration_ms: 120_000,
            format: 'MP3',
            channels: 'Stereo',
            sample_rate: 44_100,
        };
        const eventRecordings = [
            {
                ...base,
                id: 'rec-current',
                slug: 'current-slug',
                copy_symbol: '001',
                title: 'Current',
                subtitle: 'Current subtitle',
                stream_url: null,
                file_path: 'audio/current.mp3',
            },
            {
                ...base,
                id: 'rec-other',
                slug: 'other-slug',
                copy_symbol: '002',
                title: 'Other',
                subtitle: 'Other subtitle',
                stream_url: '/media/other.mp3',
                file_path: null,
            },
        ];
        const { wrapper } = mountPlayer(
            {
                recordingId: 'rec-current',
                eventRecordings,
                src: '/media/current.mp3',
                title: 'Current',
                subtitle: 'Current subtitle',
                copySymbol: '001',
                canManageSegments: true,
            },
            media,
        );
        const header = () => wrapper.findComponent(PlayerHeaderStub);
        const mapped = header().props('recordings') as Array<{ id: string; slug: string }>;

        expect(mapped.map((recording) => recording.id)).toEqual(['rec-current', 'rec-other']);
        expect(header().props()).toMatchObject({
            activeRecordingId: 'rec-current',
            copySymbol: '001',
        });
        expect(mapped[1]?.slug).toBe('other-slug');

        header().vm.$emit('select-recording', mapped[1]);
        await nextTick();

        expect(wrapper.emitted('select-recording')).toEqual([[{ id: 'rec-other', slug: 'other-slug' }]]);
        expect(wrapper.findComponent({ name: 'VideoScreen' }).props('src')).toBe('/media/current.mp3');
        expect(media.play).not.toHaveBeenCalled();
    });

    it('autoplays on mount when requested and resets when autoplay turns off', async () => {
        const media = createFakeMedia({ duration: Number.NaN });
        const { wrapper } = mountPlayer({ src: '/media/audio.mp3', autoplay: true }, media);

        await nextTick();
        await nextTick();
        expect(media.play).toHaveBeenCalledTimes(1);

        await wrapper.setProps({ autoplay: false });
        await nextTick();
        await wrapper.setProps({ autoplay: true, src: '/media/audio-2.mp3' });
        await nextTick();
        await nextTick();
        expect(media.play).toHaveBeenCalledTimes(2);
    });

    it('passes media metadata and window flags to its children', async () => {
        store().activeSegmentSlug = 'one';
        store().isPlaylistOpen = true;
        store().isCollapsed = true;
        const media = createFakeMedia({ readyState: 0, duration: Number.NaN });
        const { wrapper } = mountPlayer(
            {
                src: '/stream/audio/lesson.mp3',
                title: 'Lesson',
                subtitle: 'Lesson Subtitle',
                copySymbol: 'أ',
                type: 'audio',
                poster: '/poster.jpg',
                durationHint: 90,
                formatLabel: 'MP3',
                channelsLabel: 'Stereo',
                sampleRateLabel: '44100 Hz',
            },
            media,
        );

        const header = wrapper.findComponent(PlayerHeaderStub);
        expect(header.props()).toMatchObject({
            title: 'Lesson',
            subtitle: 'Lesson Subtitle',
            copySymbol: 'أ',
            isCollapsed: true,
            embedded: false,
            formatLabel: 'MP3',
        });

        const screen = wrapper.findComponent({ name: 'VideoScreen' });
        expect(screen.props()).toMatchObject({
            src: '/stream/audio/lesson.mp3',
            poster: '/poster.jpg',
            type: 'audio',
            title: 'Lesson',
            duration: 90,
            formatLabel: 'MP3',
            channelsLabel: 'Stereo',
            sampleRateLabel: '44100 Hz',
        });

        const controls = wrapper.findComponent(PlayerControlsStub);
        expect(controls.props()).toMatchObject({
            segments: [
                { id: 'seg-1', slug: 'one', title: 'One', start: 10, end: 20 },
                { id: 'seg-2', slug: 'two', title: 'Two', start: 30, end: 40 },
            ],
            activeSegmentSlug: 'one',
            isPlaylistOpen: true,
            isCollapsed: true,
            showPlaylist: true,
        });

        expect(wrapper.findComponent(PlayerPlaylistStub).props()).toMatchObject({
            title: 'Lesson',
            activeSlug: 'one',
            duration: 90,
            canManageSegments: true,
        });
        expect(media.readyState).toBe(0);
        expect(screen.props('duration')).toBe(90);
    });

    it('hides the playlist toggle when segments are disabled and none exist', () => {
        const { wrapper } = mountPlayer({
            src: '/stream/audio/lesson.mp3',
            canManageSegments: false,
            segments: [],
        });

        expect(wrapper.findComponent(PlayerControlsStub).props('showPlaylist')).toBe(false);
    });

    it('keeps playlist and collapse state local when embedded', async () => {
        const { wrapper } = mountPlayer({
            embedded: true,
            canManageSegments: false,
            src: '/stream/audio/lesson.mp3',
            segments: [],
        });

        expect(wrapper.findComponent(PlayerHeaderStub).props('embedded')).toBe(true);
        expect(store().isPlaylistOpen).toBe(false);
        expect(wrapper.findComponent(PlayerPlaylistStub).exists()).toBe(false);

        await wrapper.find('[data-test="controls-playlist"]').trigger('click');

        expect(store().isPlaylistOpen).toBe(false);
        expect(wrapper.findComponent(PlayerPlaylistStub).exists()).toBe(true);

        await wrapper.find('[data-test="header-collapse"]').trigger('click');
        expect(store().isCollapsed).toBe(false);
        expect(wrapper.findComponent(PlayerHeaderStub).props('isCollapsed')).toBe(true);
        expect(wrapper.findComponent(PlayerControlsStub).props('isCollapsed')).toBe(true);

        await wrapper.find('[data-test="playlist-close"]').trigger('click');
        expect(wrapper.findComponent(PlayerPlaylistStub).exists()).toBe(false);
    });

    it('syncs duration into the store and forwards media events', async () => {
        const readyMedia = createFakeMedia({ duration: 150 });
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' }, readyMedia);
        await nextTick();

        expect(store().mediaDuration).toBe(150);
        expect(wrapper.findComponent(PlayerControlsStub).props('duration')).toBe(150);

        const eventsMedia = createFakeMedia({ readyState: 0, duration: 80 });
        const eventsPlayer = mountPlayer({ src: '/stream/audio/a.mp3' }, eventsMedia).wrapper;
        await nextTick();
        const now = vi.spyOn(Date, 'now').mockReturnValue(2000);

        eventsMedia.readyState = 1;
        eventsMedia.dispatch('loadedmetadata');
        await nextTick();

        expect(eventsPlayer.emitted('ready')).toHaveLength(1);
        expect(eventsPlayer.findComponent(PlayerControlsStub).props('duration')).toBe(80);

        eventsMedia.currentTime = 25;
        eventsMedia.dispatch('timeupdate');
        await nextTick();

        expect(eventsPlayer.emitted('timeupdate')).toEqual([[{ currentTime: 25, duration: 80 }]]);
        expect(store().currentTime).toBe(25);

        eventsMedia.dispatch('ended');
        expect(eventsPlayer.emitted('ended')).toHaveLength(1);
        expect(now).toHaveBeenCalled();
    });

    it('does not mirror window-mode time updates into the store when embedded', async () => {
        const media = createFakeMedia({ duration: 60 });
        const { wrapper } = mountPlayer({ embedded: true, src: '/stream/audio/a.mp3' }, media);
        await nextTick();
        const now = vi.spyOn(Date, 'now').mockReturnValue(3000);
        media.currentTime = 12;

        media.dispatch('timeupdate');
        await nextTick();

        expect(wrapper.emitted('timeupdate')).toEqual([[{ currentTime: 12, duration: 60 }]]);
        expect(store().currentTime).toBe(0);
        expect(now).toHaveBeenCalled();
    });
});

describe('MediaPlayer control interactions', () => {
    it('delegates playback, seek, volume, rate, loop and playlist controls', async () => {
        const media = createFakeMedia({ volume: 0.8 });
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' }, media);

        await wrapper.find('[data-test="controls-play"]').trigger('click');
        expect(media.play).toHaveBeenCalledTimes(1);

        await wrapper.find('[data-test="controls-seek"]').trigger('click');
        expect(media.currentTime).toBe(12);

        await wrapper.find('[data-test="controls-volume"]').trigger('click');
        expect(media.volume).toBe(0.25);

        await wrapper.find('[data-test="controls-rate"]').trigger('click');
        expect(media.playbackRate).toBe(1.5);

        await wrapper.find('[data-test="controls-loop"]').trigger('click');
        expect(wrapper.findComponent(PlayerControlsStub).props('loopRange')).toEqual({
            start: 12,
            end: null,
            active: false,
        });

        await wrapper.find('[data-test="controls-playlist"]').trigger('click');
        expect(store().isPlaylistOpen).toBe(true);
        expect(wrapper.findComponent(PlayerPlaylistStub).exists()).toBe(true);

        media.play.mockClear();
        await wrapper.find('[data-test="controls-add"]').trigger('click');
        expect(media.pause).toHaveBeenCalledTimes(1);
    });

    it('selects a segment by seeking, updating active state and emitting', async () => {
        const media = createFakeMedia();
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' }, media);

        await wrapper.find('[data-test="controls-select"]').trigger('click');

        expect(media.currentTime).toBe(10);
        expect(store().activeSegmentSlug).toBe('one');
        expect(wrapper.emitted('segment-change')).toEqual([
            [{ id: 'seg-1', slug: 'one', title: 'One', start: 10, end: 20 }],
        ]);
    });

    it('forwards playlist events without navigating by itself', async () => {
        store().isPlaylistOpen = true;
        const media = createFakeMedia();
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' }, media);

        await wrapper.find('[data-test="playlist-commit"]').trigger('click');
        expect(wrapper.emitted('add-segment')).toEqual([[{ start: 5, title: 'New' }]]);

        await wrapper.find('[data-test="playlist-delete"]').trigger('click');
        expect(wrapper.emitted('delete-segment')).toEqual([
            [{ id: 'seg-2', slug: 'two', title: 'Two', start: 30, end: 40 }],
        ]);

        await wrapper.find('[data-test="playlist-update"]').trigger('click');
        expect(wrapper.emitted('update-segment')).toEqual([
            [{ id: 'seg-2', slug: 'two', title: 'Two', start: 30, end: 40 }],
        ]);

        await wrapper.find('[data-test="playlist-navigate-full"]').trigger('click');
        expect(wrapper.emitted('navigate-full')).toHaveLength(1);

        media.play.mockClear();
        await wrapper.find('[data-test="playlist-add"]').trigger('click');
        expect(media.pause).toHaveBeenCalledTimes(1);

        await wrapper.find('[data-test="playlist-select"]').trigger('click');
        expect(media.currentTime).toBe(30);
        expect(store().activeSegmentSlug).toBe('two');
        expect(wrapper.emitted('segment-change')).toHaveLength(1);

        await wrapper.find('[data-test="playlist-close"]').trigger('click');
        expect(store().isPlaylistOpen).toBe(false);
    });

    it('reacts to external seek requests only in window mode', async () => {
        const media = createFakeMedia();
        mountPlayer({ src: '/stream/audio/a.mp3' }, media);

        store().requestSeek(42);
        await nextTick();
        expect(media.currentTime).toBe(42);
        expect(store().currentTime).toBe(42);

        const embeddedMedia = createFakeMedia();
        mountPlayer({ embedded: true, src: '/stream/audio/a.mp3' }, embeddedMedia);
        await nextTick();

        store().requestSeek(15);
        await nextTick();
        expect(embeddedMedia.currentTime).toBe(0);
    });

    it('auto-tracks the active segment while playing unless playback is paused', async () => {
        store().activeSegmentSlug = 'one';
        const media = createFakeMedia();
        const { wrapper } = mountPlayer(
            {
                src: '/stream/audio/a.mp3',
                segments: [
                    { id: 'seg-1', slug: 'one', title: 'One', start: 10, end: 20 },
                    { id: 'seg-2', slug: 'two', title: 'Two', start: 30, end: 40 },
                    { id: 'seg-3', slug: 'three', title: 'Three', start: 50 },
                ],
            },
            media,
        );
        await nextTick();
        const now = vi.spyOn(Date, 'now').mockReturnValue(1000);

        media.paused = false;
        media.dispatch('play');
        media.currentTime = 35;
        now.mockReturnValue(1300);
        media.dispatch('timeupdate');
        await nextTick();

        expect(store().activeSegmentSlug).toBe('two');

        media.currentTime = 55;
        now.mockReturnValue(1600);
        media.dispatch('timeupdate');
        await nextTick();
        expect(store().activeSegmentSlug).toBe('three');

        media.paused = true;
        media.dispatch('pause');
        media.currentTime = 15;
        now.mockReturnValue(1900);
        media.dispatch('timeupdate');
        await nextTick();
        expect(store().activeSegmentSlug).toBe('three');
        expect(wrapper.findComponent(PlayerControlsStub).props('activeSegmentSlug')).toBe('three');
    });

    it('auto-tracks the local active segment in embedded mode without touching the store', async () => {
        const media = createFakeMedia();
        const { wrapper } = mountPlayer(
            {
                embedded: true,
                src: '/stream/audio/a.mp3',
                segments: [{ id: 'seg-1', slug: 'one', title: 'One', start: 10, end: 20 }],
            },
            media,
        );
        await nextTick();
        const now = vi.spyOn(Date, 'now').mockReturnValue(1000);

        media.paused = false;
        media.dispatch('play');
        media.currentTime = 15;
        now.mockReturnValue(1300);
        media.dispatch('timeupdate');
        await nextTick();

        expect(store().activeSegmentSlug).toBeNull();
        expect(wrapper.findComponent(PlayerControlsStub).props('activeSegmentSlug')).toBe('one');
    });
});

describe('MediaPlayer window interactions', () => {
    it('starts dragging only for a floating window outside window buttons', async () => {
        const startDrag = vi.spyOn(store(), 'startDrag');
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' });
        await nextTick();
        startDrag.mockClear();

        await wrapper.find('[data-test="header-drag-control"]').trigger('click');
        expect(startDrag).not.toHaveBeenCalled();

        await wrapper.find('[data-test="header-drag"]').trigger('click');
        expect(startDrag).toHaveBeenCalledTimes(1);

        store().setDockMode(true, false);
        await nextTick();
        await wrapper.find('[data-test="header-drag"]').trigger('click');
        expect(startDrag).toHaveBeenCalledTimes(1);

        store().setDockMode(false, false);
        store().sizeMode = 'full';
        await nextTick();
        await wrapper.find('[data-test="header-drag"]').trigger('click');
        expect(startDrag).toHaveBeenCalledTimes(1);

        const embedded = mountPlayer({ embedded: true, src: '/stream/audio/a.mp3' }).wrapper;
        await embedded.find('[data-test="header-drag"]').trigger('click');
        expect(startDrag).toHaveBeenCalledTimes(1);
    });

    it('cycles sizes using the context-specific allowed modes', async () => {
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' });
        await wrapper.find('[data-test="header-cycle"]').trigger('click');
        expect(store().sizeMode).toBe('theater');

        store().sizeMode = 'standard';
        await wrapper.setProps({ isStudioContext: true });
        await wrapper.find('[data-test="header-cycle"]').trigger('click');
        expect(store().sizeMode).toBe('mini');

        store().sizeMode = 'standard';
        store().setIntegratedMode(true);
        await nextTick();
        await wrapper.find('[data-test="header-cycle"]').trigger('click');
        expect(store().sizeMode).toBe('mini');
    });

    it('toggles dock mode, preserves floating position and emits the event', async () => {
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' });
        await nextTick();
        const setDockMode = vi.spyOn(store(), 'setDockMode');
        const updatePosition = vi.spyOn(store(), 'updatePosition');

        await wrapper.find('[data-test="header-dock"]').trigger('click');
        expect(setDockMode).toHaveBeenCalledWith(false, true);
        expect(wrapper.emitted('toggle-dock')).toHaveLength(1);

        setDockMode.mockClear();
        store().setDockMode(true, false);
        await nextTick();
        const root = wrapper.find('.pot-window-v2').element as HTMLElement;
        root.getBoundingClientRect = () => rect(55, 66);

        await wrapper.find('[data-test="header-dock"]').trigger('click');
        expect(updatePosition).toHaveBeenCalledWith(55, 66);
        expect(setDockMode).toHaveBeenCalledWith(false, false);
        expect(wrapper.emitted('toggle-dock')).toHaveLength(2);
    });

    it('does not handle window actions when embedded', async () => {
        const setDockMode = vi.spyOn(store(), 'setDockMode');
        const updatePosition = vi.spyOn(store(), 'updatePosition');
        store().setDockMode(true, false);
        const { wrapper } = mountPlayer({ embedded: true, src: '/stream/audio/a.mp3' });
        setDockMode.mockClear();
        updatePosition.mockClear();

        await wrapper.find('[data-test="header-dock"]').trigger('click');
        await wrapper.find('[data-test="header-cycle"]').trigger('click');

        expect(setDockMode).not.toHaveBeenCalled();
        expect(updatePosition).not.toHaveBeenCalled();
        expect(wrapper.emitted('toggle-dock')).toBeUndefined();
        expect(store().sizeMode).toBe('standard');
    });

    it('pauses and closes the player, hiding the window only in window mode', async () => {
        const media = createFakeMedia();
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' }, media);

        await wrapper.find('[data-test="header-close"]').trigger('click');

        expect(media.pause).toHaveBeenCalledTimes(1);
        expect(store().isOpen).toBe(false);
        expect(wrapper.emitted('close')).toHaveLength(1);

        store().setOpen(true);
        const embedded = mountPlayer({ embedded: true, src: '/stream/audio/a.mp3' });
        store().setOpen(false);
        await nextTick();

        await embedded.wrapper.find('[data-test="header-close"]').trigger('click');
        expect(embedded.wrapper.emitted('close')).toHaveLength(1);
        expect(store().isOpen).toBe(false);
    });

    it('enters and exits fullscreen through the browser API', async () => {
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' });
        await nextTick();
        const root = wrapper.find('.pot-window-v2').element as HTMLElement;
        const requestFullscreen = vi.fn();
        root.requestFullscreen = requestFullscreen;

        await wrapper.find('[data-test="controls-fullscreen"]').trigger('click');
        expect(requestFullscreen).toHaveBeenCalledTimes(1);

        Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: root });
        const exitFullscreen = vi.fn(() => Promise.resolve());
        Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFullscreen });
        await wrapper.find('[data-test="controls-fullscreen"]').trigger('click');
        expect(exitFullscreen).toHaveBeenCalledTimes(1);
    });

    it('shows resize handles only for a floating, uncollapsed standard window', async () => {
        const startResize = vi.spyOn(store(), 'startResize');
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' });
        await nextTick();
        expect(wrapper.find('[data-test="resize-handles"]').exists()).toBe(true);

        await wrapper.find('[data-test="resize-handles"]').trigger('click');
        expect(startResize).toHaveBeenCalledWith({ clientX: 1 }, 'se');

        store().sizeMode = 'full';
        await nextTick();
        expect(wrapper.find('[data-test="resize-handles"]').exists()).toBe(false);

        store().sizeMode = 'standard';
        store().isCollapsed = true;
        await nextTick();
        expect(wrapper.find('[data-test="resize-handles"]').exists()).toBe(false);

        store().isCollapsed = false;
        store().setDockMode(true, false);
        await nextTick();
        expect(wrapper.find('[data-test="resize-handles"]').exists()).toBe(false);

        const embedded = mountPlayer({ embedded: true, src: '/stream/audio/a.mp3' }).wrapper;
        expect(embedded.find('[data-test="resize-handles"]').exists()).toBe(false);
    });
});

describe('MediaPlayer keyboard and cleanup', () => {
    it('handles playback shortcuts while open and ignores them when blocked', async () => {
        const media = createFakeMedia({ volume: 0.8 });
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' }, media);
        await nextTick();
        const now = vi.spyOn(Date, 'now').mockReturnValue(1000);

        const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
        window.dispatchEvent(space);
        expect(media.play).toHaveBeenCalledTimes(1);
        expect(space.defaultPrevented).toBe(true);

        media.currentTime = 30;
        now.mockReturnValue(1400);
        media.dispatch('timeupdate');
        await nextTick();

        const right = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
        window.dispatchEvent(right);
        expect(media.currentTime).toBe(40);
        expect(right.defaultPrevented).toBe(true);

        const left = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true });
        window.dispatchEvent(left);
        expect(media.currentTime).toBe(30);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
        expect(media.muted).toBe(true);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
        expect(media.muted).toBe(false);

        const root = wrapper.find('.pot-window-v2').element as HTMLElement;
        const requestFullscreen = vi.fn();
        root.requestFullscreen = requestFullscreen;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
        expect(requestFullscreen).toHaveBeenCalledTimes(1);

        const input = document.createElement('input');
        document.body.appendChild(input);
        media.play.mockClear();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', ctrlKey: true }));
        expect(media.play).not.toHaveBeenCalled();

        store().setOpen(false);
        await nextTick();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
        expect(media.play).not.toHaveBeenCalled();

        store().setOpen(true);
        store().isCollapsed = true;
        await nextTick();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
        expect(media.play).not.toHaveBeenCalled();
    });

    it('exposes seek and cleans up window listeners and drag state on unmount', async () => {
        const media = createFakeMedia();
        const { wrapper } = mountPlayer({ src: '/stream/audio/a.mp3' }, media);
        await nextTick();

        wrapper.vm.seek(9);
        expect(media.currentTime).toBe(9);

        const cancelDrag = vi.spyOn(store(), 'cancelDrag');
        const cancelResize = vi.spyOn(store(), 'cancelResize');
        const removeListener = vi.spyOn(window, 'removeEventListener');

        wrapper.unmount();
        wrappers.pop();

        expect(cancelDrag).toHaveBeenCalledTimes(1);
        expect(cancelResize).toHaveBeenCalledTimes(1);
        expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function));
    });
});
