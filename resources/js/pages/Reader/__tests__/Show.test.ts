// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const routerVisit = vi.hoisted(() => vi.fn());
const page = vi.hoisted(() => ({
    props: {
        auth: { user: { id: 'user-1' } } as { user: { id: string } | null },
    },
}));

vi.mock('@inertiajs/vue3', () => ({
    Head: { name: 'Head', props: ['title'], template: '<div />' },
    Link: {
        name: 'Link',
        props: ['href'],
        template: '<a :href="href"><slot /></a>',
    },
    usePage: () => page,
    router: {
        visit: routerVisit,
        reload: vi.fn(),
        delete: vi.fn(),
    },
}));

import MediaPlayer from '../../../components/player/MediaPlayer.vue';
import { MEDIA_AUTOPLAY_STORAGE_KEY, scheduleMediaAutoplay } from '../../../composables/mediaAutoplay';
import {
    createClock,
    dispatchTimeUpdate,
    prepareMediaElement,
} from '../../../components/player/__tests__/mediaTestHelpers';
import { useReaderStore, type ReaderPageProps } from '../../../composables/readerStore';
import ReaderShow from '../Show.vue';

const MediaSyncStub = {
    name: 'MediaSync',
    props: ['currentTime', 'hierarchy', 'activeSlug'],
    emits: ['seek', 'scroll'],
    template:
        '<div data-test="media-sync"><button data-test="media-sync-seek" @click="$emit(\'seek\', 30)">seek</button></div>',
};

const wrapperStubs = {
    ContentView: { name: 'ContentView', props: ['html', 'fontSize'], template: '<div data-test="content" />' },
    MediaSync: MediaSyncStub,
    ProgressBar: { name: 'ProgressBar', props: ['progress'], template: '<div />' },
    ReadingControls: { name: 'ReadingControls', props: ['isOpen'], emits: ['close'], template: '<div />' },
    SearchPanel: { name: 'SearchPanel', emits: ['close', 'select'], template: '<div />' },
    TableOfContents: { name: 'TableOfContents', emits: ['close'], template: '<div />' },
};

const baseProps = (overrides: Partial<ReaderPageProps> = {}): ReaderPageProps => ({
    type: 'audio',
    entity: {
        id: 'audio-1',
        title: 'Lesson One',
        subtitle: null,
        copy_symbol: null,
        slug: 'lesson-one',
        entity_type: 'audio',
        label: 'صوتي',
        is_media: true,
        is_restricted: false,
        stream_url: null,
        file_path: 'audio/lesson one.mp3',
        duration_ms: 65_000,
    },
    content: null,
    html_content: '',
    is_full_view: true,
    active_child_id: null,
    active_slug: null,
    hierarchy: [
        {
            id: 'node-1',
            parent_id: null,
            title: 'Part One',
            slug: 'part-one',
            node_type: 'segment',
            order: 1,
            depth: 0,
            is_leaf: true,
            start_ms: 5_000,
            end_ms: 15_000,
        },
        {
            id: 'node-2',
            parent_id: null,
            title: 'Part Two',
            slug: 'part-two',
            node_type: 'segment',
            order: 2,
            depth: 0,
            is_leaf: true,
            start_ms: 20_000,
            end_ms: null,
        },
    ],
    reading_position: null,
    siblings_content: [],
    event_recordings: [],
    title: 'Lesson One | القارئ',
    ...overrides,
});

const store = () => useReaderStore();

const resetReaderState = (): void => {
    const reader = store();

    reader.currentNode = null;
    reader.entity = null;
    reader.type = null;
    reader.hierarchy = [];
    reader.searchResults = [];
    reader.fontSize = 18;
    reader.theme = 'light';
    reader.isFullscreen = false;
    reader.isTocOpen = true;
    reader.isSearchOpen = false;
    reader.isFullView = false;
    reader.activeChildId = null;
    reader.scrollProgress = 0;
    reader.bookmarks = [];
    reader.isLoading = false;
    reader.isMediaVisible = true;
};

const wrappers: Array<{ unmount: () => void }> = [];

const mountReader = (props: Partial<ReaderPageProps> = {}) => {
    const wrapper = mount(ReaderShow, {
        props: baseProps(props) as never,
        global: { stubs: wrapperStubs },
        attachTo: document.body,
    });
    wrappers.push(wrapper);

    return wrapper;
};

const installImmediateAnimationFrames = (): (() => void) => {
    const originalRequest = globalThis.requestAnimationFrame;
    const originalCancel = globalThis.cancelAnimationFrame;

    globalThis.requestAnimationFrame = ((callback: FrameRequestCallback) => {
        callback(0);

        return 1;
    }) as typeof globalThis.requestAnimationFrame;
    globalThis.cancelAnimationFrame = vi.fn() as unknown as typeof globalThis.cancelAnimationFrame;

    return () => {
        globalThis.requestAnimationFrame = originalRequest;
        globalThis.cancelAnimationFrame = originalCancel;
    };
};

const openSearch = async (wrapper: ReturnType<typeof mountReader>) => {
    await wrapper.find('[aria-label="البحث في الكيان"]').trigger('click');
    await nextTick();

    return wrapper.findComponent({ name: 'SearchPanel' });
};

const originalRequestFullscreenDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'requestFullscreen');

beforeEach(() => {
    localStorage.clear();
    routerVisit.mockReset();
    page.props.auth = { user: { id: 'user-1' } };
    resetReaderState();
    document.documentElement.className = '';
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
        configurable: true,
        writable: true,
        value: vi.fn().mockResolvedValue(undefined),
    });
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.useRealTimers();
    vi.restoreAllMocks();

    if (originalRequestFullscreenDescriptor) {
        Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', originalRequestFullscreenDescriptor);
    } else {
        delete (HTMLElement.prototype as unknown as Record<string, unknown>).requestFullscreen;
    }

    document.body.innerHTML = '';
    document.documentElement.className = '';
    resetReaderState();
    page.props.auth = { user: { id: 'user-1' } };
    routerVisit.mockReset();
    sessionStorage.clear();
});

describe('Reader hosting the player', () => {
    it('passes the resolved audio source and mapped segments to the embedded player', async () => {
        const wrapper = mountReader({
            entity: { ...baseProps().entity, subtitle: 'Lesson Subtitle', copy_symbol: 'ط-1' },
        });
        const player = wrapper.findComponent(MediaPlayer);

        expect(player.exists()).toBe(true);
        expect(player.props()).toMatchObject({
            src: '/stream/audio/audio/lesson%20one.mp3',
            type: 'audio',
            title: 'Lesson One',
            subtitle: 'Lesson Subtitle',
            copySymbol: 'ط-1',
            embedded: true,
            canManageSegments: false,
            durationHint: 65,
        });
        expect(player.props('segments')).toEqual([
            { id: 'node-1', slug: 'part-one', title: 'Part One', start: 5, end: 15 },
            { id: 'node-2', slug: 'part-two', title: 'Part Two', start: 20, end: undefined },
        ]);
        expect(wrapper.find('audio').attributes('src')).toBe('/stream/audio/audio/lesson%20one.mp3');

        const sync = wrapper.findComponent(MediaSyncStub);
        expect(sync.props()).toMatchObject({
            currentTime: 0,
            hierarchy: baseProps().hierarchy,
            activeSlug: null,
        });

        await nextTick();
        const audio = wrapper.find('audio').element as HTMLAudioElement;
        audio.currentTime = 12;
        audio.dispatchEvent(new Event('timeupdate'));
        await nextTick();
        await nextTick();

        expect(wrapper.findComponent(MediaSyncStub).props('currentTime')).toBe(12);
    });

    it('passes event recordings and the current recording id to the player', () => {
        const wrapper = mountReader({
            event_recordings: [
                {
                    id: 'audio-1',
                    slug: 'lesson-one',
                    title: 'Lesson One',
                    subtitle: 'Lesson Subtitle',
                    copy_symbol: '001',
                    stream_url: null,
                    file_path: 'audio/lesson one.mp3',
                    cover_path: null,
                    duration_ms: 65_000,
                    format: 'mp3',
                    channels: 'Mono',
                    sample_rate: 44_100,
                },
                {
                    id: 'audio-2',
                    slug: 'lesson-two',
                    title: 'Lesson Two',
                    subtitle: null,
                    copy_symbol: '002',
                    stream_url: 'https://cdn.example.test/two.mp3',
                    file_path: null,
                    cover_path: null,
                    duration_ms: 30_000,
                    format: 'mp3',
                    channels: 'Stereo',
                    sample_rate: null,
                },
            ],
        });
        const player = wrapper.findComponent(MediaPlayer);

        expect(player.props('recordingId')).toBe('audio-1');
        expect(player.props('eventRecordings')).toEqual([
            expect.objectContaining({
                id: 'audio-1',
                copy_symbol: '001',
                file_path: 'audio/lesson one.mp3',
            }),
            expect.objectContaining({
                id: 'audio-2',
                copy_symbol: '002',
                stream_url: 'https://cdn.example.test/two.mp3',
            }),
        ]);
    });

    it('navigates to the selected event recording and schedules autoplay', async () => {
        const wrapper = mountReader({
            event_recordings: [
                {
                    id: 'audio-1',
                    slug: 'lesson-one',
                    title: 'Lesson One',
                    subtitle: 'Lesson Subtitle',
                    copy_symbol: '001',
                    stream_url: null,
                    file_path: 'audio/lesson one.mp3',
                    cover_path: null,
                    duration_ms: 65_000,
                    format: 'mp3',
                    channels: 'Mono',
                    sample_rate: 44_100,
                },
                {
                    id: 'audio-2',
                    slug: 'lesson-two',
                    title: 'Lesson Two',
                    subtitle: null,
                    copy_symbol: '002',
                    stream_url: 'https://cdn.example.test/two.mp3',
                    file_path: null,
                    cover_path: null,
                    duration_ms: 30_000,
                    format: 'mp3',
                    channels: 'Stereo',
                    sample_rate: null,
                },
            ],
        });

        await wrapper.findAll('.recording-chip')[1]?.trigger('click');

        expect(routerVisit).toHaveBeenCalledWith('/reader/audio/lesson-two');
        expect(sessionStorage.getItem(MEDIA_AUTOPLAY_STORAGE_KEY)).toBe('audio-2');
    });

    it('consumes a scheduled autoplay for the reader recording on mount', () => {
        scheduleMediaAutoplay('audio-1');
        const wrapper = mountReader();

        expect(wrapper.findComponent(MediaPlayer).props('autoplay')).toBe(true);
        expect(sessionStorage.getItem(MEDIA_AUTOPLAY_STORAGE_KEY)).toBeNull();
    });

    it('uses the stream URL for video entities and passes no segments when empty', () => {
        const wrapper = mountReader({
            type: 'video',
            entity: {
                ...baseProps().entity,
                entity_type: 'video',
                title: 'Clip One',
                slug: 'clip-one',
                stream_url: 'https://cdn.example.test/clip.mp4',
                file_path: 'videos/clip.mp4',
                duration_ms: null,
            },
            hierarchy: [],
        });
        const player = wrapper.findComponent(MediaPlayer);

        expect(player.props()).toMatchObject({
            src: 'https://cdn.example.test/clip.mp4',
            type: 'video',
            title: 'Clip One',
            durationHint: null,
            segments: [],
        });
        expect(wrapper.find('video').attributes('src')).toBe('https://cdn.example.test/clip.mp4');
    });

    it('shows the unavailable state when the media entity has no source', () => {
        const wrapper = mountReader({
            entity: {
                ...baseProps().entity,
                stream_url: null,
                file_path: null,
                duration_ms: null,
            },
            hierarchy: [],
        });

        expect(wrapper.findComponent(MediaPlayer).props('src')).toBeNull();
        expect(wrapper.find('[role="status"]').text()).toContain('الوسائط غير متاحة');
        expect(wrapper.find('audio').attributes('src')).toBeUndefined();
    });

    it('does not render the player or media sync for non-media entities', () => {
        const wrapper = mountReader({
            type: 'book',
            entity: {
                ...baseProps().entity,
                entity_type: 'book',
                label: 'كتاب',
                is_media: false,
                file_path: null,
                stream_url: null,
                duration_ms: null,
            },
            hierarchy: [],
        });

        expect(wrapper.findComponent(MediaPlayer).exists()).toBe(false);
        expect(wrapper.findComponent(MediaSyncStub).exists()).toBe(false);
        expect(wrapper.find('[data-test="content"]').exists()).toBe(true);
    });

    it('plays and seeks the reader player from MediaSync and time updates', async () => {
        const wrapper = mountReader();
        await nextTick();
        await nextTick();

        const audio = wrapper.find('audio').element as HTMLAudioElement;
        prepareMediaElement(audio, 120);
        await nextTick();

        const stage = () => wrapper.find('.stage');
        await stage().trigger('click');
        await nextTick();
        expect(audio.paused).toBe(false);
        expect(stage().attributes('aria-label')).toBe('إيقاف مؤقت');

        await wrapper.find('[data-test="media-sync-seek"]').trigger('click');
        await nextTick();
        await nextTick();

        expect(audio.currentTime).toBe(30);
        expect(wrapper.find('.big-time').text()).toBe('0:30');

        const clock = createClock();
        clock.advance();
        dispatchTimeUpdate(audio, 42);
        await nextTick();
        await nextTick();

        expect(wrapper.findComponent(MediaSyncStub).props('currentTime')).toBe(42);
        expect(wrapper.find('.big-time').text()).toBe('0:42');

        await stage().trigger('click');
        await nextTick();
        expect(audio.paused).toBe(true);
        expect(stage().attributes('aria-label')).toBe('تشغيل');
    });
});

describe('Reader segment navigation and seeking', () => {
    it('navigates to the child id when the player emits segment-change', async () => {
        const wrapper = mountReader();
        const player = wrapper.findComponent(MediaPlayer);

        player.vm.$emit('segment-change', {
            id: 'node-2',
            slug: 'part-two',
            title: 'Part Two',
            start: 20,
        });
        await nextTick();

        expect(routerVisit).toHaveBeenCalledWith('/reader/audio/lesson-one/node-2', {
            preserveState: true,
            onFinish: expect.any(Function),
        });
    });

    it('does not navigate while playback auto-tracks across segments', async () => {
        const wrapper = mountReader();
        await nextTick();
        await nextTick();

        const audio = wrapper.find('audio').element as HTMLAudioElement;
        prepareMediaElement(audio, 120);
        await nextTick();

        await wrapper.find('.stage').trigger('click');
        await nextTick();

        const clock = createClock();
        clock.advance();
        dispatchTimeUpdate(audio, 22);
        await nextTick();
        await nextTick();

        expect(routerVisit).not.toHaveBeenCalled();
    });

    it('applies a pending seek once the player is ready', async () => {
        const wrapper = mountReader({ active_slug: 'part-one' });
        await nextTick();
        await nextTick();

        const audio = wrapper.find('audio').element as HTMLAudioElement;

        expect(audio.currentTime).toBe(0);

        prepareMediaElement(audio, 120);
        await nextTick();
        await nextTick();

        expect(audio.currentTime).toBe(5);
    });

    it('seeks to a search result timestamp and skips missing or non-finite timestamps', async () => {
        const wrapper = mountReader();
        await nextTick();
        await nextTick();

        const audio = wrapper.find('audio').element as HTMLAudioElement;
        prepareMediaElement(audio, 120);
        await nextTick();

        const clock = createClock();
        clock.advance();
        dispatchTimeUpdate(audio, 12);
        await nextTick();

        const panel = await openSearch(wrapper);

        panel.vm.$emit('select', {
            id: 'node-2',
            slug: 'part-two',
            title: 'Part Two',
            snippet: '',
            timestamp: null,
            page: null,
        });
        await nextTick();
        await nextTick();

        expect(routerVisit).toHaveBeenCalledWith('/reader/audio/lesson-one/node-2', {
            preserveState: true,
            onFinish: expect.any(Function),
        });
        expect(audio.currentTime).toBe(12);

        routerVisit.mockReset();
        panel.vm.$emit('select', {
            id: 'node-2',
            slug: 'part-two',
            title: 'Part Two',
            snippet: '',
            timestamp: Number.NaN,
            page: null,
        });
        await nextTick();
        await nextTick();

        expect(audio.currentTime).toBe(12);

        panel.vm.$emit('select', {
            id: 'node-2',
            slug: 'part-two',
            title: 'Part Two',
            snippet: '',
            timestamp: 7.5,
            page: null,
        });
        await nextTick();
        await nextTick();

        expect(routerVisit).toHaveBeenCalledWith('/reader/audio/lesson-one/node-2', {
            preserveState: true,
            onFinish: expect.any(Function),
        });
        expect(audio.currentTime).toBe(7.5);
    });

    it('seeks when active_slug changes outside the segment range', async () => {
        const wrapper = mountReader();
        await nextTick();
        await nextTick();

        const audio = wrapper.find('audio').element as HTMLAudioElement;
        prepareMediaElement(audio, 120);
        await nextTick();
        await nextTick();

        const clock = createClock();
        clock.advance();
        dispatchTimeUpdate(audio, 17);
        await nextTick();
        await nextTick();

        expect(wrapper.findComponent(MediaSyncStub).props('currentTime')).toBe(17);

        await wrapper.setProps({ active_slug: 'part-one' });
        await nextTick();
        await nextTick();

        expect(audio.currentTime).toBe(5);
    });

    it('does not seek when active_slug is already within the segment range', async () => {
        const wrapper = mountReader();
        await nextTick();
        await nextTick();

        const audio = wrapper.find('audio').element as HTMLAudioElement;
        prepareMediaElement(audio, 120);
        await nextTick();
        await nextTick();

        const clock = createClock();
        clock.advance();
        dispatchTimeUpdate(audio, 10);
        await nextTick();
        await nextTick();

        expect(wrapper.findComponent(MediaSyncStub).props('currentTime')).toBe(10);

        await wrapper.setProps({ active_slug: 'part-one' });
        await nextTick();
        await nextTick();

        expect(audio.currentTime).toBe(10);
    });

    it('ignores active_slug for nodes without a start time and for non-media entities', async () => {
        const hierarchyWithoutStart = [{ ...baseProps().hierarchy[0]!, start_ms: null }];
        const media = mountReader({ active_slug: 'part-one', hierarchy: hierarchyWithoutStart });

        await nextTick();
        await nextTick();

        const audio = media.find('audio').element as HTMLAudioElement;

        prepareMediaElement(audio, 120);
        await nextTick();
        await nextTick();

        expect(audio.currentTime).toBe(0);

        const book = mountReader({
            type: 'book',
            entity: {
                ...baseProps().entity,
                entity_type: 'book',
                label: 'كتاب',
                is_media: false,
                file_path: null,
                stream_url: null,
                duration_ms: null,
            },
            active_slug: 'part-one',
        });

        await nextTick();

        expect(book.findComponent(MediaPlayer).exists()).toBe(false);
        expect(book.find('[aria-label="وضع التركيز"]').exists()).toBe(false);
    });

    it('scrolls the media viewport to top when present', async () => {
        const wrapper = mountReader();
        await nextTick();

        const mediaViewport = document.createElement('div');

        mediaViewport.id = 'media-sync-viewport';
        const mediaScroll = vi.fn();

        Object.defineProperty(mediaViewport, 'scrollTo', { configurable: true, value: mediaScroll });
        document.body.appendChild(mediaViewport);

        const readerScroll = vi.fn();

        Object.defineProperty(wrapper.find('#reader-viewport').element, 'scrollTo', {
            configurable: true,
            value: readerScroll,
        });

        await wrapper.find('[aria-label="العودة إلى الأعلى"]').trigger('click');

        expect(mediaScroll).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
        expect(readerScroll).not.toHaveBeenCalled();
    });

    it('falls back to the reader viewport for scroll-to-top', async () => {
        const wrapper = mountReader();
        await nextTick();

        const readerScroll = vi.fn();

        Object.defineProperty(wrapper.find('#reader-viewport').element, 'scrollTo', {
            configurable: true,
            value: readerScroll,
        });

        await wrapper.find('[aria-label="العودة إلى الأعلى"]').trigger('click');

        expect(readerScroll).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    });

    it('normalizes bare-number and object timeupdate payloads', async () => {
        const wrapper = mountReader();
        const player = wrapper.findComponent(MediaPlayer);

        player.vm.$emit('timeupdate', 18.5);
        await nextTick();
        expect(wrapper.findComponent(MediaSyncStub).props('currentTime')).toBe(18.5);

        player.vm.$emit('timeupdate', { currentTime: 12.25, duration: 120 });
        await nextTick();
        expect(wrapper.findComponent(MediaSyncStub).props('currentTime')).toBe(12.25);

        player.vm.$emit('timeupdate', { currentTime: 'invalid' });
        await nextTick();
        expect(wrapper.findComponent(MediaSyncStub).props('currentTime')).toBe(0);
    });
});

describe('Reader keyboard and header interactions', () => {
    it('navigates previous and next with RTL shortcuts while respecting boundaries', async () => {
        const wrapper = mountReader({ active_child_id: 'node-1' });

        await nextTick();

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        await nextTick();
        expect(routerVisit).not.toHaveBeenCalled();

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
        await nextTick();
        expect(routerVisit).toHaveBeenCalledWith('/reader/audio/lesson-one/node-2', {
            preserveState: true,
            onFinish: expect.any(Function),
        });

        routerVisit.mockReset();
        await wrapper.setProps({ active_child_id: 'node-2' });
        await nextTick();

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        await nextTick();
        expect(routerVisit).toHaveBeenCalledWith('/reader/audio/lesson-one/node-1', {
            preserveState: true,
            onFinish: expect.any(Function),
        });

        routerVisit.mockReset();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
        await nextTick();
        expect(routerVisit).not.toHaveBeenCalled();
    });

    it('toggles fullscreen, TOC, search and settings from the keyboard', async () => {
        const wrapper = mountReader();
        await nextTick();

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
        expect(store().isFullscreen).toBe(true);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F' }));
        expect(store().isFullscreen).toBe(false);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 't' }));
        expect(store().isTocOpen).toBe(false);

        const slash = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });

        window.dispatchEvent(slash);
        await nextTick();

        expect(slash.defaultPrevented).toBe(true);
        expect(store().isSearchOpen).toBe(true);
        expect(wrapper.findComponent({ name: 'SearchPanel' }).exists()).toBe(true);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: ',', ctrlKey: true }));
        await nextTick();
        const controls = wrapper.findComponent({ name: 'ReadingControls' });

        expect(controls.props('isOpen')).toBe(true);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: ',', metaKey: true }));
        await nextTick();
        expect(controls.props('isOpen')).toBe(false);
    });

    it('keeps search disabled and hidden for guests', async () => {
        page.props.auth = { user: null };
        const wrapper = mountReader();

        await nextTick();

        expect(wrapper.find('[aria-label="البحث في الكيان"]').exists()).toBe(false);

        const slash = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });

        window.dispatchEvent(slash);
        await nextTick();

        expect(slash.defaultPrevented).toBe(false);
        expect(store().isSearchOpen).toBe(false);
        expect(wrapper.findComponent({ name: 'SearchPanel' }).exists()).toBe(false);
    });

    it('toggles header panels, settings and media visibility', async () => {
        const wrapper = mountReader({ active_child_id: 'node-1' });

        await nextTick();

        expect(wrapper.findComponent({ name: 'TableOfContents' }).exists()).toBe(true);
        expect(wrapper.findComponent({ name: 'SearchPanel' }).exists()).toBe(false);

        const searchButton = wrapper.find('[aria-label="البحث في الكيان"]');

        expect(searchButton.attributes('aria-pressed')).toBe('false');

        await searchButton.trigger('click');
        await nextTick();

        expect(store().isSearchOpen).toBe(true);
        expect(store().isTocOpen).toBe(false);
        expect(searchButton.attributes('aria-pressed')).toBe('true');
        expect(wrapper.findComponent({ name: 'SearchPanel' }).exists()).toBe(true);
        expect(wrapper.findComponent({ name: 'TableOfContents' }).exists()).toBe(false);

        await searchButton.trigger('click');
        await nextTick();
        expect(store().isSearchOpen).toBe(false);

        const tocButton = wrapper.find('[aria-label="فتح الفهرس"]');

        await tocButton.trigger('click');
        await nextTick();
        expect(store().isTocOpen).toBe(true);
        expect(wrapper.findComponent({ name: 'TableOfContents' }).exists()).toBe(true);

        const controls = wrapper.findComponent({ name: 'ReadingControls' });

        expect(controls.props('isOpen')).toBe(false);

        await wrapper.find('[aria-label="إعدادات القراءة"]').trigger('click');
        await nextTick();
        expect(controls.props('isOpen')).toBe(true);

        controls.vm.$emit('close');
        await nextTick();
        expect(controls.props('isOpen')).toBe(false);

        const mediaToggle = wrapper.find('[aria-label="وضع التركيز"]');

        expect(mediaToggle.attributes('aria-pressed')).toBe('false');
        expect(wrapper.find('.px-6.pb-10').attributes('style') ?? '').not.toContain('display: none');

        await mediaToggle.trigger('click');
        await nextTick();

        expect(store().isMediaVisible).toBe(false);
        expect(mediaToggle.attributes('aria-pressed')).toBe('true');
        expect(wrapper.find('.px-6.pb-10').attributes('style')).toContain('display: none');

        await mediaToggle.trigger('click');
        await nextTick();

        expect(store().isMediaVisible).toBe(true);
        expect(wrapper.find('.px-6.pb-10').attributes('style') ?? '').not.toContain('display: none');
    });

    it('renders the readable title, back link and full-view badge', async () => {
        const wrapper = mountReader();

        await nextTick();

        expect(wrapper.find('h1').text()).toBe('Lesson One');
        expect(wrapper.find('a').attributes('href')).toBe('/audios/audio-1');
        expect(wrapper.find('a').attributes('aria-label')).toBe('العودة إلى صفحة المصدر');
        expect(wrapper.text()).toContain('كامل المحتوى');
        expect(wrapper.text()).toContain('استعراض شامل');

        const partial = mountReader({ is_full_view: false, active_child_id: 'node-1' });

        await nextTick();

        expect(partial.text()).not.toContain('كامل المحتوى');
        expect(partial.text()).toContain('Part One');
    });

    it('renders book content with the current font size', async () => {
        const wrapper = mountReader({
            type: 'book',
            entity: {
                ...baseProps().entity,
                entity_type: 'book',
                label: 'كتاب',
                is_media: false,
                file_path: null,
                stream_url: null,
                duration_ms: null,
            },
            html_content: '<p>book body</p>',
        });

        await nextTick();

        const content = wrapper.findComponent({ name: 'ContentView' });

        expect(content.props('html')).toBe('<p>book body</p>');
        expect(content.props('fontSize')).toBe(18);

        store().fontSize = 24;
        await nextTick();

        expect(wrapper.findComponent({ name: 'ContentView' }).props('fontSize')).toBe(24);
    });

    it('renders every manuscript sibling page and falls back to the single content view', async () => {
        const manuscriptEntity = {
            ...baseProps().entity,
            entity_type: 'manuscript',
            label: 'مخطوطة',
            is_media: false,
            file_path: null,
            stream_url: null,
            duration_ms: null,
        };
        const wrapper = mountReader({
            type: 'manuscript',
            entity: manuscriptEntity,
            html_content: '<p>fallback</p>',
            siblings_content: [
                { id: 'p1', slug: 'page-1', title: 'Page 1', content: null, html_content: '<p>one</p>', metadata: {} },
                { id: 'p2', slug: 'page-2', title: 'Page 2', content: null, html_content: '<p>two</p>', metadata: {} },
            ],
        });

        await nextTick();

        expect(wrapper.find('#node-page-1').exists()).toBe(true);
        expect(wrapper.find('#node-page-2').exists()).toBe(true);

        const views = wrapper.findAllComponents({ name: 'ContentView' });

        expect(views).toHaveLength(2);
        expect(views[0]?.props('html')).toBe('<p>one</p>');
        expect(views[1]?.props('html')).toBe('<p>two</p>');
        expect(wrapper.find('[aria-label="وضع التركيز"]').exists()).toBe(false);

        const single = mountReader({
            type: 'manuscript',
            entity: manuscriptEntity,
            html_content: '<p>single</p>',
            siblings_content: [],
        });

        await nextTick();

        const singleViews = single.findAllComponents({ name: 'ContentView' });

        expect(singleViews).toHaveLength(1);
        expect(singleViews[0]?.props('html')).toBe('<p>single</p>');
    });

    it('disables previous and next at the hierarchy boundaries and navigates from the footer', async () => {
        const wrapper = mountReader({ active_child_id: 'node-1' });

        await nextTick();

        let buttons = wrapper.findAll('footer button');

        expect(buttons).toHaveLength(2);
        expect(wrapper.find('footer').text()).toContain('1 من 2');
        expect(buttons[0]?.attributes('disabled')).toBeDefined();
        expect(buttons[1]?.attributes('disabled')).toBeUndefined();

        await buttons[1]?.trigger('click');
        await nextTick();

        expect(routerVisit).toHaveBeenCalledWith('/reader/audio/lesson-one/node-2', {
            preserveState: true,
            onFinish: expect.any(Function),
        });

        await wrapper.setProps({ active_child_id: 'node-2' });
        await nextTick();

        buttons = wrapper.findAll('footer button');
        expect(wrapper.find('footer').text()).toContain('2 من 2');
        expect(buttons[0]?.attributes('disabled')).toBeUndefined();
        expect(buttons[1]?.attributes('disabled')).toBeDefined();

        await buttons[0]?.trigger('click');
        await nextTick();

        expect(routerVisit).toHaveBeenCalledWith('/reader/audio/lesson-one/node-1', {
            preserveState: true,
            onFinish: expect.any(Function),
        });
    });

    it('cleans up the keyboard listener on unmount', async () => {
        const removeSpy = vi.spyOn(window, 'removeEventListener');
        const wrapper = mountReader();

        await nextTick();

        const index = wrappers.indexOf(wrapper);

        if (index >= 0) {
            wrappers.splice(index, 1);
        }

        wrapper.unmount();

        expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function));

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
        expect(store().isFullscreen).toBe(false);
    });
});

describe('Reader scroll progress and position persistence', () => {
    const configureViewport = (wrapper: ReturnType<typeof mountReader>) => {
        const viewport = wrapper.find('#reader-viewport').element as HTMLElement;

        Object.defineProperty(viewport, 'scrollHeight', { configurable: true, value: 1000 });
        Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 500 });
        Object.defineProperty(viewport, 'scrollTop', { configurable: true, writable: true, value: 400 });

        return viewport;
    };

    it('updates scroll progress and persists a debounced position for authenticated readers', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const restoreFrames = installImmediateAnimationFrames();

        try {
            const wrapper = mountReader({ active_child_id: 'node-1' });

            await nextTick();

            const savePosition = vi.spyOn(store(), 'savePosition').mockResolvedValue(undefined);

            configureViewport(wrapper);

            expect(wrapper.find('[aria-label="العودة إلى الأعلى"]').isVisible()).toBe(false);

            await wrapper.find('#reader-viewport').trigger('scroll');
            await nextTick();

            expect(store().scrollProgress).toBe(80);
            expect(wrapper.find('[aria-label="العودة إلى الأعلى"]').isVisible()).toBe(true);

            await vi.advanceTimersByTimeAsync(599);
            expect(savePosition).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(1);
            expect(savePosition).toHaveBeenCalledWith('part-one', 400);
        } finally {
            restoreFrames();
        }
    });

    it('does not persist positions for guests but still updates progress', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const restoreFrames = installImmediateAnimationFrames();

        try {
            page.props.auth = { user: null };
            const wrapper = mountReader({ active_child_id: 'node-1' });

            await nextTick();

            const savePosition = vi.spyOn(store(), 'savePosition').mockResolvedValue(undefined);

            configureViewport(wrapper);

            await wrapper.find('#reader-viewport').trigger('scroll');
            await nextTick();
            await vi.advanceTimersByTimeAsync(600);

            expect(store().scrollProgress).toBe(80);
            expect(savePosition).not.toHaveBeenCalled();
        } finally {
            restoreFrames();
        }
    });

    it('restores the saved reading offset on mount for authenticated readers only', async () => {
        const scrollSpy = vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(() => {});

        mountReader({ reading_position: { scroll_offset: 420, node_slug: 'part-one' } });
        await nextTick();

        expect(scrollSpy).toHaveBeenCalledWith({ top: 420 });

        scrollSpy.mockClear();
        page.props.auth = { user: null };
        mountReader({ reading_position: { scroll_offset: 420, node_slug: 'part-one' } });
        await nextTick();

        expect(scrollSpy).not.toHaveBeenCalled();

        scrollSpy.mockClear();
        page.props.auth = { user: { id: 'user-1' } };
        mountReader({ reading_position: { scroll_offset: 0, node_slug: 'part-one' } });
        await nextTick();

        expect(scrollSpy).not.toHaveBeenCalled();

        scrollSpy.mockClear();
        mountReader({
            active_slug: 'part-two',
            active_child_id: 'node-2',
            reading_position: { scroll_offset: 420, node_slug: 'part-one' },
        });
        await nextTick();

        expect(scrollSpy).not.toHaveBeenCalled();

        scrollSpy.mockClear();
        mountReader({
            active_slug: 'part-one',
            active_child_id: 'node-1',
            reading_position: { scroll_offset: 420, node_slug: 'part-one' },
        });
        await nextTick();

        expect(scrollSpy).toHaveBeenCalledWith({ top: 420 });
    });
});
