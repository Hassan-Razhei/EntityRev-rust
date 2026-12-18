// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    confirmAction: vi.fn(),
    reload: vi.fn(),
    visit: vi.fn(),
}));

vi.mock('../../../composables/confirmDialog', () => ({
    confirmAction: mocks.confirmAction,
}));

vi.mock('@inertiajs/vue3', () => ({
    router: {
        reload: mocks.reload,
        visit: mocks.visit,
    },
}));

import { useEditorStore } from '../../../composables/editorStore';
import { useMediaStore } from '../../../composables/mediaStore';
import type { StudioEntity } from '../../../composables/studioContracts';
import MediaPlayer from '../../../components/player/MediaPlayer.vue';
import {
    createClock,
    dispatchTimeUpdate,
    prepareMediaElement,
} from '../../../components/player/__tests__/mediaTestHelpers';
import EditorPane from '../EditorPane.vue';

const TeleportStub = defineComponent({
    name: 'Teleport',
    props: ['to', 'disabled'],
    setup(_, { slots }) {
        return () => slots.default?.();
    },
});

const EditorSurfaceStub = defineComponent({
    name: 'EditorSurface',
    props: ['modelValue'],
    emits: ['update:modelValue', 'navigate'],
    template: '<div data-test="editor-surface" />',
});

const EditorToolbarStub = { name: 'EditorToolbar', template: '<div data-test="editor-toolbar" />' };
const FootnoteEditorStub = { name: 'FootnoteEditor', template: '<div data-test="footnote-editor" />' };

const ENTITY: StudioEntity = {
    id: 'entity-1',
    entity_type: 'audio',
    title: 'Lesson One',
    slug: 'lesson-one',
    label: 'صوتي',
    is_media: true,
    duration_ms: 120_000,
    stream_url: null,
    file_path: 'audio/lesson one.mp3',
};

const SEGMENT = { id: 'seg-1', slug: 'seg-1', title: 'Intro', start: 10, end: 20 };

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

const mediaStore = () => useMediaStore();
const editorStore = () => useEditorStore();

const resetStores = () => {
    const media = mediaStore();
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

    editorStore().loadDocument(null, null);
};

let fetchMock: ReturnType<typeof vi.fn>;
const wrappers: VueWrapper[] = [];

const mountPane = (props: Record<string, unknown> = {}) => {
    const wrapper = mount(EditorPane, {
        attachTo: document.body,
        props: {
            entity: ENTITY,
            defaultNodeType: 'segment',
            ...props,
        },
        global: {
            stubs: {
                Teleport: TeleportStub,
                EditorSurface: EditorSurfaceStub,
                EditorToolbar: EditorToolbarStub,
                FootnoteEditor: FootnoteEditorStub,
            },
        },
    });
    wrappers.push(wrapper);

    return wrapper;
};

const rect = (left: number, top: number, width: number, height: number): DOMRect =>
    ({
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        x: left,
        y: top,
        toJSON: () => ({}),
    }) as DOMRect;

const preparePaneMedia = async (wrapper: VueWrapper, duration = 120): Promise<HTMLMediaElement> => {
    await nextTick();
    await nextTick();

    const media = wrapper.find('audio, video').element as HTMLMediaElement;
    prepareMediaElement(media, duration);
    await nextTick();

    return media;
};

beforeEach(() => {
    resetStores();
    fetchMock = vi.fn().mockResolvedValue(jsonResponse({ message: 'ok' }));
    vi.stubGlobal('fetch', fetchMock);
    mocks.confirmAction.mockReset();
    mocks.reload.mockReset();
    mocks.visit.mockReset();
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    resetStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('Studio EditorPane media player hosting', () => {
    it('mounts the real player with the source resolved from the entity', () => {
        const wrapper = mountPane();
        const player = wrapper.findComponent(MediaPlayer);

        expect(player.exists()).toBe(true);
        expect(player.props()).toMatchObject({
            src: '/stream/audio/audio/lesson%20one.mp3',
            title: 'Lesson One',
            type: 'audio',
            durationHint: 120,
            canManageSegments: true,
            isStudioContext: true,
        });
        expect(wrapper.find('audio').attributes('src')).toBe('/stream/audio/audio/lesson%20one.mp3');
        expect(wrapper.text()).toContain('تفريغ المقاطع الصوتية');
        expect(wrapper.find('[role="status"]').exists()).toBe(false);
    });

    it('uses the stream URL for video entities and shows the unavailable state without a source', async () => {
        const video = mountPane({
            entity: {
                ...ENTITY,
                entity_type: 'video',
                stream_url: 'https://cdn.example.test/lesson.mp4',
                file_path: null,
            },
            defaultNodeType: 'scene',
        });

        expect(video.findComponent(MediaPlayer).props('src')).toBe('https://cdn.example.test/lesson.mp4');
        expect(video.findComponent(MediaPlayer).props('type')).toBe('video');
        expect(video.find('video').attributes('src')).toBe('https://cdn.example.test/lesson.mp4');
        expect(video.text()).toContain('فهرسة المشاهد المرئية');

        await video.setProps({
            entity: { ...ENTITY, stream_url: null, file_path: null },
        });
        expect(video.findComponent(MediaPlayer).props('src')).toBeNull();
        expect(video.find('[role="status"]').text()).toContain('الوسائط غير متاحة');
    });

    it('hides the player and segment editors for non-media entities', () => {
        const wrapper = mountPane({
            entity: {
                ...ENTITY,
                entity_type: 'book',
                label: 'كتاب',
                is_media: false,
                file_path: null,
            },
        });

        expect(wrapper.findComponent(MediaPlayer).exists()).toBe(false);
        expect(wrapper.text()).not.toContain('تفريغ المقاطع الصوتية');
        expect(wrapper.text()).not.toContain('فهرسة المشاهد المرئية');
        expect(wrapper.find('[data-test="editor-surface"]').exists()).toBe(true);
    });

    it('emits add-node from the player add-segment event and requires a default node type', async () => {
        const wrapper = mountPane();
        const player = wrapper.findComponent(MediaPlayer);

        player.vm.$emit('add-segment', { start: 5, title: 'New Part' });
        await nextTick();

        expect(wrapper.emitted('add-node')).toEqual([[{ type: 'segment', title: 'New Part', time: 5 }]]);

        const withoutType = mountPane({ defaultNodeType: null });
        withoutType.findComponent(MediaPlayer).vm.$emit('add-segment', { start: 5, title: 'New Part' });
        await nextTick();

        expect(withoutType.emitted('add-node')).toBeUndefined();
        expect(withoutType.text()).toContain('نوع العقدة غير متاح.');
    });

    it('creates segments through the real audio segment editor', async () => {
        const wrapper = mountPane();

        await wrapper
            .findAll('button')
            .find((button) => button.text() === 'إضافة عند الموضع')!
            .trigger('click');
        await nextTick();

        await wrapper.find('input[aria-label="عنوان العنصر الجديد"]').setValue('Part Two');
        await wrapper.find('input[aria-label="وقت البداية"]').setValue('0:30');
        await wrapper.find('input[aria-label="وقت النهاية"]').setValue('0:45');
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/segments',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({
                    entity_id: 'entity-1',
                    entity_type: 'audio',
                    title: 'Part Two',
                    start_time: 30,
                    end_time: 45,
                }),
            }),
        );
        expect(wrapper.text()).toContain('تم إنشاء المقطع.');
        expect(mocks.reload).toHaveBeenCalledWith({
            only: expect.arrayContaining(['entity', 'nodes', 'content_node', 'active_child_id']),
        });
        expect(mocks.visit).not.toHaveBeenCalled();
    });

    it('updates and deletes persisted segments from player events with confirmation', async () => {
        const wrapper = mountPane();
        const player = wrapper.findComponent(MediaPlayer);

        player.vm.$emit('update-segment', { id: 'seg-1', title: 'Renamed', start: 12, end: 18 });
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/segments/seg-1',
            expect.objectContaining({
                method: 'PUT',
                body: JSON.stringify({
                    entity_id: 'entity-1',
                    entity_type: 'audio',
                    title: 'Renamed',
                    start_time: 12,
                    end_time: 18,
                }),
            }),
        );
        expect(wrapper.text()).toContain('تم تحديث المقطع.');
        expect(mocks.reload).toHaveBeenCalledTimes(1);

        mocks.confirmAction.mockResolvedValueOnce(true);
        mediaStore().segments = [SEGMENT];
        player.vm.$emit('delete-segment', SEGMENT);
        await flushPromises();

        expect(mocks.confirmAction).toHaveBeenCalledWith({
            title: 'حذف المقطع',
            message: 'هل تريد حذف «Intro»؟',
            confirmLabel: 'حذف',
        });
        expect(fetchMock).toHaveBeenCalledWith(
            '/api/segments/seg-1',
            expect.objectContaining({
                method: 'DELETE',
                body: JSON.stringify({ entity_id: 'entity-1', entity_type: 'audio' }),
            }),
        );
        expect(mediaStore().segments).toEqual([]);
        expect(wrapper.emitted('deleted')).toEqual([[SEGMENT]]);
        expect(mocks.reload).toHaveBeenCalledTimes(1);
        expect(mocks.visit).not.toHaveBeenCalled();
    });

    it('deletes the active segment from the real playlist UI after confirmation', async () => {
        mediaStore().segments = [SEGMENT];
        mediaStore().activeSegmentSlug = 'seg-1';
        mediaStore().isPlaylistOpen = true;
        mocks.confirmAction.mockResolvedValueOnce(true);

        const wrapper = mountPane();
        await nextTick();

        const deleteButton = wrapper.find('button[aria-label="حذف المقطع"]');
        expect(deleteButton.exists()).toBe(true);
        expect(deleteButton.attributes('disabled')).toBeUndefined();

        await deleteButton.trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith('/api/segments/seg-1', expect.objectContaining({ method: 'DELETE' }));
        expect(mediaStore().segments).toEqual([]);
        expect(wrapper.emitted('deleted')).toHaveLength(1);
        expect(mocks.visit).not.toHaveBeenCalled();
    });

    it('does not delete or emit when the confirmation is refused', async () => {
        mediaStore().segments = [SEGMENT];
        mediaStore().activeSegmentSlug = 'seg-1';
        mediaStore().isPlaylistOpen = true;
        mocks.confirmAction.mockResolvedValueOnce(false);

        const wrapper = mountPane();
        await nextTick();
        await wrapper.find('button[aria-label="حذف المقطع"]').trigger('click');
        await flushPromises();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(mediaStore().segments).toHaveLength(1);
        expect(wrapper.emitted('deleted')).toBeUndefined();
    });

    it('rejects updating or deleting an unsaved segment', async () => {
        const wrapper = mountPane();
        const player = wrapper.findComponent(MediaPlayer);

        player.vm.$emit('update-segment', { slug: 'local-seg', title: 'Local' });
        await nextTick();
        expect(wrapper.text()).toContain('لا يمكن تعديل مقطع غير محفوظ بعد.');

        player.vm.$emit('delete-segment', { slug: 'local-seg', title: 'Local' });
        await nextTick();
        expect(wrapper.text()).toContain('لا يمكن حذف مقطع غير محفوظ بعد.');
        expect(fetchMock).not.toHaveBeenCalled();
        expect(mocks.confirmAction).not.toHaveBeenCalled();
    });

    it('navigates on segment change and segment editor open/seek actions', async () => {
        mediaStore().segments = [SEGMENT];
        const wrapper = mountPane();
        const player = wrapper.findComponent(MediaPlayer);

        player.vm.$emit('segment-change', SEGMENT);
        await nextTick();
        expect(wrapper.emitted('navigate')).toEqual([['seg-1']]);

        player.vm.$emit('segment-change', { title: 'No id' });
        await nextTick();
        expect(wrapper.emitted('navigate')).toHaveLength(1);

        await wrapper.find('button[title="انتقال إلى 0:10"]').trigger('click');
        expect(mediaStore().seekRequest.time).toBe(10);

        await wrapper.find('button[title="فتح تفريغ المقطع في المحرر"]').trigger('click');
        expect(wrapper.emitted('navigate')).toEqual([['seg-1'], ['seg-1']]);
    });

    it('forwards segment editor row updates through the API', async () => {
        mediaStore().segments = [SEGMENT];
        const wrapper = mountPane();

        const titleInput = wrapper.find('input[aria-label="عنوان المقطع"]');
        await titleInput.setValue('Updated');
        const saveButton = wrapper.findAll('button').find((button) => button.text() === 'حفظ')!;
        await saveButton.trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/segments/seg-1',
            expect.objectContaining({
                method: 'PUT',
                body: JSON.stringify({
                    entity_id: 'entity-1',
                    entity_type: 'audio',
                    title: 'Updated',
                    start_time: 10,
                    end_time: 20,
                }),
            }),
        );
    });

    it('updates preview props for video entities and forwards navigate-full', async () => {
        const wrapper = mountPane({
            entity: {
                ...ENTITY,
                entity_type: 'video',
                file_path: 'videos/clip.mp4',
            },
            defaultNodeType: 'scene',
        });

        await wrapper
            .findAll('button')
            .find((button) => button.text() === 'العرض الكامل')!
            .trigger('click');
        expect(wrapper.emitted('navigate-full')).toHaveLength(1);

        const player = wrapper.findComponent(MediaPlayer);
        player.vm.$emit('navigate-full');
        expect(wrapper.emitted('navigate-full')).toHaveLength(2);

        expect(wrapper.find('video').attributes('src')).toBe('/stream/video/videos/clip.mp4');
    });

    it('plays, pauses, seeks and tracks time and duration in the Studio player', async () => {
        const wrapper = mountPane();
        const media = await preparePaneMedia(wrapper, 120);
        const stage = () => wrapper.find('.pot-window-v2 .stage');

        expect(media.paused).toBe(true);
        expect(mediaStore().mediaDuration).toBe(120);
        expect(stage().attributes('aria-label')).toBe('تشغيل');
        expect(wrapper.find('.total-time-small').text()).toBe('/ 2:00');

        await stage().trigger('click');
        await nextTick();
        expect(media.paused).toBe(false);
        expect(stage().attributes('aria-label')).toBe('إيقاف مؤقت');

        const clock = createClock();
        clock.advance();
        dispatchTimeUpdate(media, 30);
        await nextTick();

        expect(mediaStore().currentTime).toBe(30);
        expect(wrapper.find('.big-time').text()).toBe('0:30');
        expect(wrapper.find('.progress').attributes('style')).toContain('width: 25%');

        const timeline = wrapper.find('.pot-window-v2 .timeline');
        timeline.element.getBoundingClientRect = () => rect(0, 0, 200, 16);
        await timeline.trigger('click', { clientX: 100 });
        await nextTick();

        expect(media.currentTime).toBe(60);
        expect(mediaStore().currentTime).toBe(60);
        expect(wrapper.find('.big-time').text()).toBe('1:00');

        await wrapper.find('.pot-window-v2 button[aria-label="التقدم 10 ثوانٍ"]').trigger('click');
        await nextTick();
        expect(media.currentTime).toBe(70);

        await wrapper.find('.pot-window-v2 button[aria-label="الرجوع 10 ثوانٍ"]').trigger('click');
        await nextTick();
        expect(media.currentTime).toBe(60);

        await stage().trigger('click');
        await nextTick();
        expect(media.paused).toBe(true);
        expect(stage().attributes('aria-label')).toBe('تشغيل');
    });

    it('auto-tracks the active segment while playing and leaves it alone when paused', async () => {
        mediaStore().segments = [
            { id: 'seg-1', slug: 'seg-1', title: 'One', start: 10, end: 20 },
            { id: 'seg-2', slug: 'seg-2', title: 'Two', start: 30, end: 40 },
        ];
        mediaStore().activeSegmentSlug = 'seg-1';

        const wrapper = mountPane();
        const media = await preparePaneMedia(wrapper, 60);
        const clock = createClock();
        const stage = wrapper.find('.pot-window-v2 .stage');

        await stage.trigger('click');
        await nextTick();
        clock.advance();
        dispatchTimeUpdate(media, 35);
        await nextTick();

        expect(mediaStore().activeSegmentSlug).toBe('seg-2');

        await stage.trigger('click');
        await nextTick();
        mediaStore().activeSegmentSlug = 'seg-1';
        clock.advance();
        dispatchTimeUpdate(media, 35);
        await nextTick();

        expect(mediaStore().activeSegmentSlug).toBe('seg-1');
    });

    it('seeks the media element from segment editor controls and external requests', async () => {
        mediaStore().segments = [{ ...SEGMENT }];
        const wrapper = mountPane();
        const media = await preparePaneMedia(wrapper, 120);

        await wrapper.find('button[title="انتقال إلى 0:10"]').trigger('click');
        await nextTick();
        await nextTick();

        expect(mediaStore().seekRequest.time).toBe(10);
        expect(media.currentTime).toBe(10);
        expect(wrapper.find('.big-time').text()).toBe('0:10');

        mediaStore().requestSeek(45);
        await nextTick();
        await nextTick();

        expect(media.currentTime).toBe(45);
        expect(wrapper.find('.big-time').text()).toBe('0:45');
    });

    it('controls volume, playback rate and loop range through the Studio controls', async () => {
        const wrapper = mountPane();
        const media = await preparePaneMedia(wrapper, 120);
        const mute = () =>
            wrapper.find(
                '.pot-window-v2 button[aria-label="كتم الصوت"], .pot-window-v2 button[aria-label="إلغاء كتم الصوت"]',
            );

        await mute().trigger('click');
        await nextTick();
        expect(media.muted).toBe(true);
        expect(media.volume).toBe(0);
        await mute().trigger('click');
        await nextTick();
        expect(media.muted).toBe(false);
        expect(media.volume).toBe(1);

        const slider = wrapper.find('.pot-window-v2 .vol-slider');
        slider.element.getBoundingClientRect = () => rect(0, 0, 100, 16);
        await slider.trigger('click', { clientX: 40 });
        await nextTick();
        expect(media.volume).toBeCloseTo(0.4);

        const volumeBox = wrapper.find('.pot-window-v2 button[aria-label="تثبيت مستوى الصوت"]').element.parentElement!;
        volumeBox.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
        await nextTick();
        expect(media.volume).toBeCloseTo(0.45);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
        await nextTick();
        expect(media.volume).toBeCloseTo(0.5);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
        await nextTick();
        expect(media.volume).toBeCloseTo(0.45);

        await wrapper.find('.pot-window-v2 button[aria-label="سرعة التشغيل"]').trigger('click');
        await nextTick();
        const option = wrapper.findAll('.pot-window-v2 button').find((button) => button.text() === '2x');
        expect(option).toBeDefined();
        await option!.trigger('click');
        await nextTick();
        expect(media.playbackRate).toBe(2);
        expect(wrapper.find('.pot-window-v2 button[aria-label="سرعة التشغيل"]').text()).toBe('2x');

        const clock = createClock();
        const loop = () => wrapper.find('.pot-window-v2 button[aria-label="تكرار مقطع"]');

        clock.advance();
        dispatchTimeUpdate(media, 10);
        await nextTick();
        await loop().trigger('click');
        await nextTick();
        expect(loop().attributes('aria-pressed')).toBe('true');

        clock.advance();
        dispatchTimeUpdate(media, 20);
        await nextTick();
        const play = vi.spyOn(media, 'play');
        await loop().trigger('click');
        await nextTick();
        expect(media.currentTime).toBe(10);
        expect(play).toHaveBeenCalled();

        media.currentTime = 25;
        media.dispatchEvent(new Event('timeupdate'));
        await nextTick();
        expect(media.currentTime).toBe(10);

        await loop().trigger('click');
        await nextTick();
        expect(loop().attributes('aria-pressed')).toBe('false');
    });

    it('opens the playlist, selects segments, seeks and navigates', async () => {
        mediaStore().segments = [{ ...SEGMENT }, { id: 'seg-2', slug: 'seg-2', title: 'Second', start: 30, end: 40 }];
        const wrapper = mountPane();
        const media = await preparePaneMedia(wrapper, 120);

        await wrapper.find('.pot-window-v2 button[aria-label="إظهار الفصول"]').trigger('click');
        await nextTick();

        expect(mediaStore().isPlaylistOpen).toBe(true);
        const playlist = () => wrapper.find('.pot-window-v2 .playlist');
        expect(playlist().exists()).toBe(true);
        expect(playlist().findAll('.item')).toHaveLength(2);

        await playlist().findAll('.item')[1].trigger('click');
        await nextTick();
        await nextTick();

        expect(media.currentTime).toBe(30);
        expect(mediaStore().activeSegmentSlug).toBe('seg-2');
        expect(wrapper.emitted('navigate')).toEqual([['seg-2']]);
        expect(playlist().findAll('.item')[1].attributes('data-active-segment')).toBe('true');

        await playlist().find('span[title="عرض كامل المحتوى"]').trigger('click');
        await nextTick();
        expect(wrapper.emitted('navigate-full')).toHaveLength(1);

        await playlist().find('button[aria-label="إغلاق قائمة الفصول"]').trigger('click');
        await nextTick();
        expect(mediaStore().isPlaylistOpen).toBe(false);
        expect(playlist().exists()).toBe(false);
    });

    it('adds a segment from the playlist UI and pauses playback', async () => {
        mediaStore().segments = [{ ...SEGMENT }];
        const wrapper = mountPane();
        const media = await preparePaneMedia(wrapper, 120);

        await wrapper.find('.pot-window-v2 .stage').trigger('click');
        await nextTick();
        expect(media.paused).toBe(false);

        await wrapper.find('.pot-window-v2 button[aria-label="إظهار الفصول"]').trigger('click');
        await nextTick();
        const playlist = () => wrapper.find('.pot-window-v2 .playlist');

        await playlist().find('button[aria-label="إضافة مقطع"]').trigger('click');
        await nextTick();
        await nextTick();

        expect(media.paused).toBe(true);
        expect(playlist().find('input[aria-label="عنوان المقطع"]').exists()).toBe(true);

        await playlist().find('input[aria-label="عنوان المقطع"]').setValue('Added');
        await playlist().find('input[aria-label="وقت المقطع"]').setValue('1:30');
        await playlist().find('button[aria-label="حفظ المقطع"]').trigger('click');
        await nextTick();

        expect(wrapper.emitted('add-node')).toEqual([[{ type: 'segment', title: 'Added', time: 90 }]]);
        expect(playlist().find('input[aria-label="عنوان المقطع"]').exists()).toBe(false);
    });

    it('edits the active segment inline in the playlist and saves via PUT', async () => {
        mediaStore().segments = [{ id: 'seg-1', slug: 'seg-1', title: 'Intro', label: 'Intro', start: 10, end: 20 }];
        mediaStore().activeSegmentSlug = 'seg-1';
        mediaStore().isPlaylistOpen = true;

        const wrapper = mountPane();
        await preparePaneMedia(wrapper, 120);
        const playlist = () => wrapper.find('.pot-window-v2 .playlist');

        await playlist().find('button[aria-label="تعديل عنوان المقطع"]').trigger('click');
        await nextTick();
        await nextTick();

        const titleInput = playlist().find<HTMLInputElement>('.player-edit-title-input');
        const timeInput = playlist().find('.item').findAll('input')[1];
        await titleInput.setValue('Renamed');
        await timeInput.setValue('0:15');
        await playlist().find('.item button[title="حفظ"]').trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/segments/seg-1',
            expect.objectContaining({
                method: 'PUT',
                body: JSON.stringify({
                    entity_id: 'entity-1',
                    entity_type: 'audio',
                    title: 'Renamed',
                    start_time: 15,
                    end_time: 20,
                }),
            }),
        );
        expect(wrapper.text()).toContain('تم تحديث المقطع.');
        expect(mocks.reload).toHaveBeenCalledTimes(1);
    });

    it('deletes a segment from the segment editor row after confirmation', async () => {
        mediaStore().segments = [{ ...SEGMENT }];
        mocks.confirmAction.mockResolvedValueOnce(true);

        const wrapper = mountPane();
        await preparePaneMedia(wrapper, 120);
        await wrapper.find('button[aria-label="حذف المقطع"]').trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/segments/seg-1',
            expect.objectContaining({
                method: 'DELETE',
                body: JSON.stringify({ entity_id: 'entity-1', entity_type: 'audio' }),
            }),
        );
        expect(mediaStore().segments).toEqual([]);
        expect(wrapper.emitted('deleted')).toEqual([[SEGMENT]]);
    });

    it('collapses, cycles size, resets layout from the menu and closes the window', async () => {
        const wrapper = mountPane();
        const media = await preparePaneMedia(wrapper, 120);
        const root = () => wrapper.find('.pot-window-v2');

        const collapse = wrapper.find('.pot-window-v2 [aria-label="تصغير المشغّل"]');
        await collapse.trigger('click');
        await nextTick();
        expect(mediaStore().isCollapsed).toBe(true);
        expect(wrapper.find('.pot-window-v2 .stage').attributes('style')).toContain('display: none');
        expect(collapse.attributes('aria-pressed')).toBe('true');
        expect(collapse.attributes('title')).toBe('توسيع');

        await collapse.trigger('click');
        await nextTick();
        expect(mediaStore().isCollapsed).toBe(false);
        expect(collapse.attributes('aria-pressed')).toBe('false');
        expect(wrapper.find('.pot-window-v2 .stage').attributes('style') ?? '').not.toContain('display: none');

        const cycle = wrapper.find('.pot-window-v2 [aria-label="تغيير حجم المشغّل"]');
        await cycle.trigger('click');
        await nextTick();
        expect(mediaStore().sizeMode).toBe('mini');
        expect(root().classes()).toContain('mode-mini');
        await cycle.trigger('click');
        await nextTick();
        expect(mediaStore().sizeMode).toBe('standard');
        expect(root().classes()).not.toContain('mode-mini');

        mediaStore().type = 'audio';
        mediaStore().updatePosition(500, 400);
        mediaStore().updateDimensions(700, 500);
        mediaStore().sizeMode = 'mini';
        mediaStore().isCollapsed = true;
        await nextTick();

        await wrapper.find('.pot-window-v2 .pot-logo').trigger('click');
        await nextTick();
        expect(wrapper.find('.pot-window-v2 [role="menu"]').exists()).toBe(true);
        await wrapper.find('.pot-window-v2 [role="menu"] [role="menuitem"]').trigger('click');
        await nextTick();

        expect(mediaStore().windowPos).toEqual({ left: 20, top: 130 });
        expect(mediaStore().dimensions).toEqual({ width: 500, height: 240 });
        expect(mediaStore().sizeMode).toBe('standard');
        expect(mediaStore().isCollapsed).toBe(false);
        expect(wrapper.find('.pot-window-v2 [role="menu"]').exists()).toBe(false);

        await wrapper.find('.pot-window-v2 .stage').trigger('click');
        await nextTick();
        expect(media.paused).toBe(false);

        await wrapper.find('.pot-window-v2 [aria-label="إغلاق المشغّل"]').trigger('click');
        await nextTick();
        expect(media.paused).toBe(true);
        expect(mediaStore().isOpen).toBe(false);
        expect(root().attributes('style')).toContain('display: none');
    });

    it('drags, resizes and docks the floating Studio window', async () => {
        const wrapper = mountPane();
        await preparePaneMedia(wrapper, 120);
        expect(mediaStore().dimensions).toEqual({ width: 500, height: 240 });

        const root = wrapper.find('.pot-window-v2').element as HTMLElement;
        root.getBoundingClientRect = () => rect(20, 130, 500, 240);

        await wrapper
            .find('.pot-window-v2 [aria-label="إغلاق المشغّل"]')
            .trigger('pointerdown', { clientX: 30, clientY: 140 });
        expect(mediaStore().isDragging).toBe(false);

        await wrapper.find('.pot-window-v2 .header').trigger('pointerdown', { clientX: 30, clientY: 140 });
        expect(mediaStore().isDragging).toBe(true);

        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 60, clientY: 180 }));
        await nextTick();
        expect(mediaStore().windowPos).toEqual({ left: 50, top: 170 });

        window.dispatchEvent(new PointerEvent('pointerup'));
        expect(mediaStore().isDragging).toBe(false);
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 120, clientY: 220 }));
        expect(mediaStore().windowPos).toEqual({ left: 50, top: 170 });

        root.getBoundingClientRect = () => rect(0, 0, 500, 240);
        expect(wrapper.find('.pot-window-v2 .resize-handle').exists()).toBe(true);
        await wrapper.find('.pot-window-v2 .resize-handle').trigger('pointerdown', { clientX: 500, clientY: 240 });
        expect(mediaStore().isResizing).toBe(true);

        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 620, clientY: 310 }));
        await nextTick();
        expect(mediaStore().dimensions).toEqual({ width: 620, height: 310 });

        window.dispatchEvent(new PointerEvent('pointerup'));
        expect(mediaStore().isResizing).toBe(false);

        const dock = wrapper.find('.pot-window-v2 [aria-label="تثبيت أو تعويم المشغّل"]');
        await dock.trigger('click');
        await nextTick();
        expect(mediaStore().isIntegrated).toBe(true);
        expect(mediaStore().isFloating).toBe(false);
        expect(dock.attributes('aria-pressed')).toBe('true');
        expect(wrapper.find('.pot-window-v2').classes()).toContain('relative');
        expect(wrapper.find('.pot-window-v2 .resize-handle').exists()).toBe(false);

        root.getBoundingClientRect = () => rect(45, 55, 620, 310);
        await dock.trigger('click');
        await nextTick();
        expect(mediaStore().isIntegrated).toBe(false);
        expect(mediaStore().isFloating).toBe(true);
        expect(mediaStore().windowPos).toEqual({ left: 45, top: 55 });
        expect(wrapper.find('.pot-window-v2').classes()).toContain('fixed');
        expect(wrapper.find('.pot-window-v2 .resize-handle').exists()).toBe(true);
    });

    it('handles fullscreen and playback keyboard shortcuts in the Studio window', async () => {
        const wrapper = mountPane();
        const media = await preparePaneMedia(wrapper, 120);
        const root = wrapper.find('.pot-window-v2').element as HTMLElement;
        const clock = createClock();

        const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
        window.dispatchEvent(space);
        await nextTick();
        expect(space.defaultPrevented).toBe(true);
        expect(media.paused).toBe(false);

        clock.advance();
        dispatchTimeUpdate(media, 30);
        await nextTick();

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
        await nextTick();
        expect(media.currentTime).toBe(40);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
        await nextTick();
        expect(media.currentTime).toBe(30);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
        await nextTick();
        expect(media.muted).toBe(true);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
        await nextTick();
        expect(media.muted).toBe(false);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
        await nextTick();
        expect(media.volume).toBeCloseTo(0.95);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
        await nextTick();
        expect(media.volume).toBeCloseTo(1);

        const requestFullscreen = vi.fn();
        root.requestFullscreen = requestFullscreen;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
        expect(requestFullscreen).toHaveBeenCalledTimes(1);

        const input = document.createElement('input');
        document.body.appendChild(input);
        input.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        await nextTick();
        expect(media.paused).toBe(false);

        const collapse = wrapper.find('.pot-window-v2 [aria-label="تصغير المشغّل"]');
        await collapse.trigger('click');
        await nextTick();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
        await nextTick();
        expect(media.paused).toBe(false);

        const currentTime = media.currentTime;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        await nextTick();
        expect(media.currentTime).toBe(currentTime);
    });

    it('supports video playback and seeking in the Studio', async () => {
        const wrapper = mountPane({
            entity: { ...ENTITY, entity_type: 'video', file_path: 'videos/clip.mp4' },
            defaultNodeType: 'scene',
        });
        const media = await preparePaneMedia(wrapper, 60);
        const stage = () => wrapper.find('.pot-window-v2 .stage');

        expect(wrapper.find('video').exists()).toBe(true);
        await stage().trigger('click');
        await nextTick();
        expect(media.paused).toBe(false);

        const clock = createClock();
        clock.advance();
        dispatchTimeUpdate(media, 12);
        await nextTick();
        expect(mediaStore().currentTime).toBe(12);
        expect(wrapper.find('.big-time').text()).toBe('0:12');

        const timeline = wrapper.find('.pot-window-v2 .timeline');
        timeline.element.getBoundingClientRect = () => rect(0, 0, 100, 16);
        await timeline.trigger('click', { clientX: 50 });
        await nextTick();
        expect(media.currentTime).toBe(30);
        expect(wrapper.find('.big-time').text()).toBe('0:30');

        await stage().trigger('click');
        await nextTick();
        expect(media.paused).toBe(true);
    });

    it('toggles playback once when Space is pressed on the focused stage or header controls', async () => {
        const wrapper = mountPane();
        const media = await preparePaneMedia(wrapper, 120);
        const stage = wrapper.find('.pot-window-v2 .stage');

        (stage.element as HTMLElement).focus();
        const stageKey = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
        stage.element.dispatchEvent(stageKey);
        await nextTick();

        expect(stageKey.defaultPrevented).toBe(true);
        expect(media.paused).toBe(false);

        stage.element.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
        await nextTick();
        expect(media.paused).toBe(true);

        const collapse = wrapper.find('.pot-window-v2 [aria-label="تصغير المشغّل"]');
        (collapse.element as HTMLElement).focus();
        collapse.element.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
        await nextTick();

        expect(mediaStore().isCollapsed).toBe(true);
        expect(media.paused).toBe(true);
    });
});
