// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const routerVisit = vi.hoisted(() => vi.fn());
const page = vi.hoisted(() => ({
    props: {
        auth: { user: { id: 'user-1' } },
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
import {
    createClock,
    dispatchTimeUpdate,
    prepareMediaElement,
} from '../../../components/player/__tests__/mediaTestHelpers';
import type { ReaderPageProps } from '../../../composables/readerStore';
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
    title: 'Lesson One | القارئ',
    ...overrides,
});

const wrappers: Array<{ unmount: () => void }> = [];

const mountReader = (props: Partial<ReaderPageProps> = {}) => {
    const wrapper = mount(ReaderShow, {
        props: baseProps(props) as never,
        global: { stubs: wrapperStubs },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('Reader hosting the player', () => {
    it('passes the resolved audio source and mapped segments to the embedded player', async () => {
        const wrapper = mountReader();
        const player = wrapper.findComponent(MediaPlayer);

        expect(player.exists()).toBe(true);
        expect(player.props()).toMatchObject({
            src: '/stream/audio/audio/lesson%20one.mp3',
            type: 'audio',
            title: 'Lesson One',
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
