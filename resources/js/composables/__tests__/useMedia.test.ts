// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick, ref, shallowRef, type Ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { TIME_UPDATE_INTERVAL_MS, formatMediaTime, parseMediaTime, useMedia } from '../useMedia';

const TRACKED_EVENTS = ['play', 'pause', 'waiting', 'playing', 'timeupdate', 'loadedmetadata', 'ended', 'progress'];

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
    dispatch: (event: string, payload?: unknown) => void;
    listenerCount: (event: string) => number;
}

const createFakeMedia = (overrides: Partial<FakeMedia> = {}): FakeMedia => {
    const listeners = new Map<string, Array<{ handler: EventListener; once: boolean }>>();

    const add = (event: string, handler: EventListener, options?: AddEventListenerOptions | boolean) => {
        const list = listeners.get(event) ?? [];
        const once = typeof options === 'object' && options?.once === true;
        list.push({ handler, once });
        listeners.set(event, list);
    };

    const remove = (event: string, handler: EventListener) => {
        const list = listeners.get(event);
        if (!list) return;
        listeners.set(
            event,
            list.filter((entry) => entry.handler !== handler),
        );
    };

    const element = {
        currentTime: 0,
        duration: 120,
        paused: true,
        volume: 1,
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
        addEventListener: vi.fn(add),
        removeEventListener: vi.fn(remove),
        dispatch: (event: string, payload?: unknown) => {
            for (const entry of [...(listeners.get(event) ?? [])]) {
                if (entry.once) remove(event, entry.handler);
                entry.handler(payload as Event);
            }
        },
        listenerCount: (event: string) => listeners.get(event)?.length ?? 0,
        ...overrides,
    } as FakeMedia;

    return element;
};

const wrappers: Array<{ unmount: () => void }> = [];

const mountMedia = async (
    element: FakeMedia | Ref<FakeMedia | null> | Ref<Ref<FakeMedia | null>> | null,
    events: {
        timeupdate?: (data: { currentTime: number; duration: number }) => void;
        ready?: () => void;
        ended?: () => void;
    } = {},
) => {
    const mediaRef = typeof element === 'object' && element !== null && 'value' in element ? element : ref(element);
    let api!: ReturnType<typeof useMedia>;

    const wrapper = mount({
        setup() {
            api = useMedia(mediaRef as Parameters<typeof useMedia>[0], events);

            return () => null;
        },
    });
    wrappers.push(wrapper);
    await nextTick();

    return { wrapper, api, mediaRef };
};

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('formatMediaTime', () => {
    it('formats seconds, minutes and hours', () => {
        expect(formatMediaTime(null)).toBe('00:00');
        expect(formatMediaTime(undefined)).toBe('00:00');
        expect(formatMediaTime(0)).toBe('00:00');
        expect(formatMediaTime(Number.NaN)).toBe('00:00');
        expect(formatMediaTime(5)).toBe('0:05');
        expect(formatMediaTime(65)).toBe('1:05');
        expect(formatMediaTime(3600)).toBe('1:00:00');
        expect(formatMediaTime(3661)).toBe('1:01:01');
    });
});

describe('parseMediaTime', () => {
    it('parses HH:MM:SS, MM:SS, raw seconds and trimmed values', () => {
        expect(parseMediaTime('1:02:03')).toBe(3723);
        expect(parseMediaTime('01:30')).toBe(90);
        expect(parseMediaTime(' 0:45 ')).toBe(45);
        expect(parseMediaTime('90')).toBe(90);
        expect(parseMediaTime(' 120 ')).toBe(120);
    });

    it('rejects malformed or out-of-range values', () => {
        expect(parseMediaTime(null)).toBeNaN();
        expect(parseMediaTime(undefined)).toBeNaN();
        expect(parseMediaTime('')).toBeNaN();
        expect(parseMediaTime('abc')).toBeNaN();
        expect(parseMediaTime('-5')).toBeNaN();
        expect(parseMediaTime('1:60')).toBeNaN();
        expect(parseMediaTime('1:60:00')).toBeNaN();
        expect(parseMediaTime('1:00:99')).toBeNaN();
        expect(parseMediaTime('1:2:3:4')).toBeNaN();
    });
});

describe('useMedia playback controls', () => {
    it('plays, pauses and toggles playback on the media element', async () => {
        const element = createFakeMedia();
        const { api } = await mountMedia(element);

        api.play();
        expect(element.play).toHaveBeenCalledTimes(1);

        element.paused = false;
        api.togglePlay();
        expect(element.pause).toHaveBeenCalledTimes(1);

        element.paused = true;
        api.togglePlay();
        expect(element.play).toHaveBeenCalledTimes(2);

        api.pause();
        expect(element.pause).toHaveBeenCalledTimes(2);
    });

    it('does nothing when no media element is attached', async () => {
        const { api } = await mountMedia(null);

        expect(() => {
            api.play();
            api.pause();
            api.togglePlay();
            api.seek(10);
            api.setVolume(0.5);
            api.toggleMute();
            api.setPlaybackRate(1.5);
            api.toggleLoopPoint();
        }).not.toThrow();

        expect(api.volume.value).toBe(1);
        expect(api.playbackRate.value).toBe(1);
    });

    it('unwraps nested refs to find the element', async () => {
        const element = createFakeMedia();
        const inner = ref<FakeMedia | null>(element);
        const outer = ref(inner);
        const { api } = await mountMedia(outer as unknown as Ref<Ref<FakeMedia | null>>);

        expect(element.listenerCount('timeupdate')).toBe(1);
        expect(api.duration.value).toBe(120);
    });

    it('seeks immediately when the target is inside the seekable range and clamps it', async () => {
        const element = createFakeMedia();
        const { api } = await mountMedia(element);

        api.seek(30);
        expect(element.currentTime).toBe(30);
        expect(api.currentTime.value).toBe(30);

        api.seek(-10);
        expect(element.currentTime).toBe(0);

        api.seek(500);
        expect(element.currentTime).toBe(120);

        api.currentTime.value = 20;
        api.skip(5);
        expect(element.currentTime).toBe(25);

        api.currentTime.value = 2;
        api.skip(-10);
        expect(element.currentTime).toBe(0);
    });

    it('skips when no element is attached without throwing', async () => {
        const { api } = await mountMedia(null);

        api.currentTime.value = 10;
        expect(() => api.skip(5)).not.toThrow();
        expect(api.currentTime.value).toBe(10);
    });

    it('clamps volume, mutes at zero and tracks the last audible volume', async () => {
        const element = createFakeMedia();
        const { api } = await mountMedia(element);

        api.setVolume(0.4);
        expect(element.volume).toBe(0.4);
        expect(element.muted).toBe(false);
        expect(api.volume.value).toBe(0.4);
        expect(api.isMuted.value).toBe(false);

        api.setVolume(2);
        expect(element.volume).toBe(1);
        expect(api.volume.value).toBe(1);

        api.setVolume(-1);
        expect(element.volume).toBe(0);
        expect(element.muted).toBe(true);
        expect(api.isMuted.value).toBe(true);

        api.setVolume(0.6);
        expect(element.muted).toBe(false);
        expect(api.isMuted.value).toBe(false);
    });

    it('toggles mute and restores the last audible volume', async () => {
        const element = createFakeMedia({ volume: 0.8 });
        const { api } = await mountMedia(element);

        api.toggleMute();
        expect(element.muted).toBe(true);
        expect(element.volume).toBe(0);
        expect(api.volume.value).toBe(0);
        expect(api.isMuted.value).toBe(true);

        api.toggleMute();
        expect(element.muted).toBe(false);
        expect(element.volume).toBe(0.8);
        expect(api.volume.value).toBe(0.8);
        expect(api.isMuted.value).toBe(false);
    });

    it('restores full volume when muting from an already silent element', async () => {
        const element = createFakeMedia({ volume: 0, muted: true });
        const { api } = await mountMedia(element);

        api.toggleMute();

        expect(element.muted).toBe(false);
        expect(element.volume).toBe(1);
        expect(api.volume.value).toBe(1);
    });

    it('sets the playback rate on the element and ref', async () => {
        const element = createFakeMedia();
        const { api } = await mountMedia(element);

        api.setPlaybackRate(1.5);

        expect(element.playbackRate).toBe(1.5);
        expect(api.playbackRate.value).toBe(1.5);
    });
});

describe('useMedia loop range', () => {
    it('sets start and end points, activates the loop and rewinds playback', async () => {
        const element = createFakeMedia();
        const { api } = await mountMedia(element);
        api.currentTime.value = 10;

        api.toggleLoopPoint();
        expect(api.loopRange.value).toEqual({ start: 10, end: null, active: false });

        api.currentTime.value = 25;
        api.toggleLoopPoint();
        expect(api.loopRange.value).toEqual({ start: 10, end: 25, active: true });
        expect(element.currentTime).toBe(10);
        expect(element.play).toHaveBeenCalledTimes(1);

        api.toggleLoopPoint();
        expect(api.loopRange.value).toEqual({ start: null, end: null, active: false });
    });

    it('moves the start point when the second click is not later', async () => {
        const element = createFakeMedia();
        const { api } = await mountMedia(element);

        api.currentTime.value = 10;
        api.toggleLoopPoint();
        api.currentTime.value = 4;
        api.toggleLoopPoint();

        expect(api.loopRange.value).toEqual({ start: 4, end: null, active: false });
        expect(element.play).not.toHaveBeenCalled();
    });

    it('enforces an active loop on every timeupdate even inside the throttle window', async () => {
        const now = vi.spyOn(Date, 'now').mockReturnValue(5000);
        const element = createFakeMedia({ currentTime: 10 });
        const emit = { timeupdate: vi.fn() };
        const { api } = await mountMedia(element, emit);

        element.currentTime = 11;
        element.dispatch('timeupdate');
        emit.timeupdate.mockClear();

        api.currentTime.value = 10;
        api.toggleLoopPoint();
        api.currentTime.value = 20;
        api.toggleLoopPoint();
        element.play.mockClear();

        now.mockReturnValue(5100);
        element.currentTime = 25;
        element.dispatch('timeupdate');

        expect(element.currentTime).toBe(10);
        expect(emit.timeupdate).not.toHaveBeenCalled();
    });
});

describe('useMedia timeupdate throttling', () => {
    it('updates state at most once per 250ms of rapid timeupdates', async () => {
        expect(TIME_UPDATE_INTERVAL_MS).toBe(250);

        const element = createFakeMedia({ currentTime: 10 });
        const events = { timeupdate: vi.fn() };
        const { api } = await mountMedia(element, events);
        const now = vi.spyOn(Date, 'now').mockReturnValue(1000);

        element.dispatch('timeupdate');
        expect(events.timeupdate).toHaveBeenCalledTimes(1);
        expect(events.timeupdate).toHaveBeenCalledWith({ currentTime: 10, duration: 120 });
        expect(api.currentTime.value).toBe(10);

        element.currentTime = 11;
        now.mockReturnValue(1100);
        element.dispatch('timeupdate');
        expect(events.timeupdate).toHaveBeenCalledTimes(1);
        expect(api.currentTime.value).toBe(10);

        now.mockReturnValue(1300);
        element.dispatch('timeupdate');
        expect(events.timeupdate).toHaveBeenCalledTimes(2);
        expect(events.timeupdate).toHaveBeenLastCalledWith({ currentTime: 11, duration: 120 });
        expect(api.currentTime.value).toBe(11);
    });
});

describe('useMedia media events', () => {
    it('tracks play, pause, waiting and playing states', async () => {
        const element = createFakeMedia();
        const { api } = await mountMedia(element);

        element.paused = false;
        element.dispatch('play');
        expect(api.isPlaying.value).toBe(true);

        element.paused = true;
        element.dispatch('pause');
        expect(api.isPlaying.value).toBe(false);

        element.dispatch('waiting');
        expect(api.isWaiting.value).toBe(true);

        element.dispatch('playing');
        expect(api.isWaiting.value).toBe(false);
        expect(api.isPlaying.value).toBe(true);
    });

    it('reads duration and volume on loadedmetadata and also when already ready', async () => {
        const ready = vi.fn();
        const element = createFakeMedia({ duration: 95, volume: 0.7, muted: true });
        const { api } = await mountMedia(element, { ready });

        expect(api.duration.value).toBe(95);
        expect(api.volume.value).toBe(0.7);
        expect(api.isMuted.value).toBe(true);
        expect(ready).toHaveBeenCalledTimes(1);

        element.duration = Number.POSITIVE_INFINITY;
        element.volume = 0.3;
        element.muted = false;
        element.dispatch('loadedmetadata');

        expect(api.duration.value).toBe(0);
        expect(api.volume.value).toBe(0.3);
        expect(api.isMuted.value).toBe(false);
        expect(ready).toHaveBeenCalledTimes(2);
    });

    it('does not load metadata when the element is not ready yet', async () => {
        const ready = vi.fn();
        const element = createFakeMedia({ readyState: 0, duration: 50 });
        const { api } = await mountMedia(element, { ready });

        expect(ready).not.toHaveBeenCalled();
        expect(api.duration.value).toBe(0);

        element.readyState = 1;
        element.dispatch('loadedmetadata');
        expect(api.duration.value).toBe(50);
        expect(ready).toHaveBeenCalledTimes(1);
    });

    it('emits ended when playback finishes', async () => {
        const ended = vi.fn();
        const element = createFakeMedia();
        await mountMedia(element, { ended });

        element.dispatch('ended');

        expect(ended).toHaveBeenCalledTimes(1);
    });

    it('computes the buffered percentage only when duration is known', async () => {
        const element = createFakeMedia({ duration: 200 });
        const { api } = await mountMedia(element);

        element.buffered = { length: 1, end: () => 50 };
        element.dispatch('progress');
        expect(api.buffered.value).toBe(25);

        element.buffered = { length: 0, end: () => 0 };
        element.dispatch('progress');
        expect(api.buffered.value).toBe(25);
    });
});

describe('useMedia seek fallback safety', () => {
    const mountSeekableMedia = async (overrides: Partial<FakeMedia> = {}) => {
        const element = createFakeMedia({
            readyState: 2,
            seekable: { length: 1, start: () => 50, end: () => 100 },
            ...overrides,
        });

        return { element, ...(await mountMedia(element)) };
    };

    it('queues a seek until metadata is ready', async () => {
        const element = createFakeMedia({
            readyState: 0,
            duration: 60,
            seekable: { length: 1, start: () => 0, end: () => 60 },
        });
        const { api } = await mountMedia(element);

        api.seek(15);
        expect(element.currentTime).toBe(0);
        expect(element.listenerCount('loadedmetadata')).toBe(2);
        expect(element.listenerCount('canplay')).toBe(1);

        element.readyState = 2;
        element.dispatch('loadedmetadata');

        expect(element.currentTime).toBe(15);
        expect(api.currentTime.value).toBe(15);
        expect(element.listenerCount('loadedmetadata')).toBe(1);
        expect(element.listenerCount('canplay')).toBe(0);
    });

    it('invalidates a queued seek when a newer seek replaces it', async () => {
        const element = createFakeMedia({
            readyState: 0,
            duration: 60,
            seekable: { length: 1, start: () => 0, end: () => 60 },
        });
        const { api } = await mountMedia(element);

        api.seek(15);
        api.seek(30);

        expect(element.listenerCount('loadedmetadata')).toBe(2);
        expect(element.listenerCount('canplay')).toBe(1);

        element.readyState = 2;
        element.dispatch('canplay');

        expect(element.currentTime).toBe(30);
        expect(api.currentTime.value).toBe(30);
    });

    it('waits for canplay when the media has a duration but no seekable range', async () => {
        const element = createFakeMedia({
            readyState: 2,
            duration: 100,
            seekable: { length: 0, start: () => 0, end: () => 0 },
        });
        const { api } = await mountMedia(element);

        api.seek(20);
        expect(element.currentTime).toBe(0);
        expect(element.listenerCount('canplay')).toBe(1);

        element.seekable = { length: 1, start: () => 0, end: () => 100 };
        element.dispatch('canplay');

        expect(element.currentTime).toBe(20);
        expect(element.listenerCount('canplay')).toBe(0);
    });

    it('does not let a stale fallback timer override a newer seek', async () => {
        vi.useFakeTimers();

        const { api, element } = await mountSeekableMedia();

        api.seek(10);
        expect(vi.getTimerCount()).toBeGreaterThanOrEqual(1);

        api.seek(80);
        expect(element.currentTime).toBe(80);
        expect(vi.getTimerCount()).toBe(0);

        await vi.advanceTimersByTimeAsync(600);
        expect(element.currentTime).toBe(80);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('cancels the fallback timer when progress makes the target seekable', async () => {
        vi.useFakeTimers();

        const { api, element } = await mountSeekableMedia();

        api.seek(10);
        expect(vi.getTimerCount()).toBeGreaterThanOrEqual(1);

        element.seekable = { length: 1, start: () => 0, end: () => 120 };
        element.dispatch('progress');

        expect(element.currentTime).toBe(10);
        expect(vi.getTimerCount()).toBe(0);

        await vi.advanceTimersByTimeAsync(600);
        expect(element.currentTime).toBe(10);
    });

    it('applies the queued seek after the 500ms fallback expires', async () => {
        vi.useFakeTimers();

        const { api, element } = await mountSeekableMedia();

        api.seek(10);
        expect(element.currentTime).toBe(0);
        expect(element.listenerCount('progress')).toBe(2);

        await vi.advanceTimersByTimeAsync(499);
        expect(element.currentTime).toBe(0);

        await vi.advanceTimersByTimeAsync(1);
        expect(element.currentTime).toBe(10);
        expect(api.currentTime.value).toBe(10);
        expect(element.listenerCount('progress')).toBe(1);

        await vi.advanceTimersByTimeAsync(600);
        expect(element.currentTime).toBe(10);
    });

    it('keeps waiting through progress when the target is still past the seekable end', async () => {
        vi.useFakeTimers();

        const { api, element } = await mountSeekableMedia();

        api.seek(10);
        element.seekable = { length: 1, start: () => 0, end: () => 5 };
        element.dispatch('progress');
        expect(element.currentTime).toBe(0);
        expect(vi.getTimerCount()).toBeGreaterThanOrEqual(1);

        await vi.advanceTimersByTimeAsync(500);
        expect(element.currentTime).toBe(10);
    });

    it('clears a pending fallback timer on unmount', async () => {
        vi.useFakeTimers();

        const { api, element, wrapper } = await mountSeekableMedia();

        api.seek(10);
        expect(vi.getTimerCount()).toBeGreaterThanOrEqual(1);

        wrapper.unmount();

        expect(vi.getTimerCount()).toBe(0);

        await vi.advanceTimersByTimeAsync(600);
        expect(element.currentTime).toBe(0);
    });

    it('handles seek assignment errors from the element', async () => {
        const element = createFakeMedia();
        Object.defineProperty(element, 'currentTime', {
            configurable: true,
            get: () => 0,
            set: () => {
                throw new Error('not ready');
            },
        });
        const { api } = await mountMedia(element);

        expect(() => api.seek(15)).not.toThrow();
    });
});

describe('useMedia element lifecycle', () => {
    it('moves listeners when the media element ref changes and loads metadata of the new element', async () => {
        const first = createFakeMedia({ duration: 50 });
        const second = createFakeMedia({ readyState: 1, duration: 80, volume: 0.4 });
        const mediaRef = shallowRef<FakeMedia | null>(first);
        const ready = vi.fn();
        const { api } = await mountMedia(mediaRef, { ready });

        expect(ready).toHaveBeenCalledTimes(1);
        expect(mediaRef.value).toBe(first);
        TRACKED_EVENTS.forEach((event) => expect(first.listenerCount(event)).toBe(1));

        mediaRef.value = second;
        await nextTick();

        TRACKED_EVENTS.forEach((event) => {
            expect(first.listenerCount(event)).toBe(0);
            expect(second.listenerCount(event)).toBe(1);
            expect(first.removeEventListener).toHaveBeenCalledWith(event, expect.any(Function));
        });
        expect(api.duration.value).toBe(80);
        expect(api.volume.value).toBe(0.4);
        expect(ready).toHaveBeenCalledTimes(2);
    });

    it('clears pending seek work and timers when the element changes', async () => {
        vi.useFakeTimers();
        const first = createFakeMedia({
            readyState: 2,
            seekable: { length: 1, start: () => 50, end: () => 100 },
        });
        const second = createFakeMedia();
        const mediaRef = shallowRef<FakeMedia | null>(first);
        const { api } = await mountMedia(mediaRef);

        api.seek(10);
        expect(vi.getTimerCount()).toBeGreaterThanOrEqual(1);

        mediaRef.value = second;
        await nextTick();

        expect(vi.getTimerCount()).toBe(0);
        await vi.advanceTimersByTimeAsync(600);
        expect(first.currentTime).toBe(0);
        expect(second.currentTime).toBe(0);
    });

    it('removes every media listener on unmount', async () => {
        const element = createFakeMedia();
        const { wrapper } = await mountMedia(element);

        TRACKED_EVENTS.forEach((event) => expect(element.listenerCount(event)).toBe(1));

        wrapper.unmount();

        TRACKED_EVENTS.forEach((event) => {
            expect(element.removeEventListener).toHaveBeenCalledWith(event, expect.any(Function));
            expect(element.listenerCount(event)).toBe(0);
        });
    });

    it('removes queued seek listeners on unmount', async () => {
        const element = createFakeMedia({ readyState: 0, duration: 60 });
        const { api, wrapper } = await mountMedia(element);

        api.seek(10);
        expect(element.listenerCount('loadedmetadata')).toBe(2);
        expect(element.listenerCount('canplay')).toBe(1);

        wrapper.unmount();

        expect(element.listenerCount('loadedmetadata')).toBe(0);
        expect(element.listenerCount('canplay')).toBe(0);
    });
});
