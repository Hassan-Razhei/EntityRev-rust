// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useMediaStore } from '../mediaStore';

const store = () => useMediaStore();

const resetMediaStore = () => {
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

const rect = (width: number, height: number, left = 0, top = 0): DOMRect =>
    ({
        x: left,
        y: top,
        left,
        top,
        right: left + width,
        bottom: top + height,
        width,
        height,
        toJSON: () => ({}),
    }) as DOMRect;

const windowTarget = (bounds = rect(500, 480, 100, 120)) => {
    const element = document.createElement('div');
    element.className = 'pot-window-v2';
    element.getBoundingClientRect = () => bounds;
    document.body.appendChild(element);

    return element;
};

beforeEach(() => {
    resetMediaStore();
});

afterEach(() => {
    resetMediaStore();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

describe('mediaStore window state', () => {
    it('returns one shared store and starts in the floating standard mode', () => {
        const media = store();

        expect(useMediaStore()).toBe(media);
        expect(media.isFloating).toBe(true);
        expect(media.sizeMode).toBe('standard');
        expect(media.isOpen).toBe(true);
        expect(media.windowPos).toEqual({ left: 343, top: 150 });
        expect(media.dimensions).toEqual({ width: 500, height: 480 });
    });

    it('tracks docked and integrated modes as non-floating', () => {
        const media = store();

        media.setDockMode(true, false);
        expect(media.isDocked).toBe(true);
        expect(media.isIntegrated).toBe(false);
        expect(media.isFloating).toBe(false);

        media.setDockMode(false, true);
        expect(media.isDocked).toBe(false);
        expect(media.isIntegrated).toBe(true);
        expect(media.isFloating).toBe(false);

        media.setDockMode(false, false);
        expect(media.isFloating).toBe(true);
    });

    it('toggles maximize only while floating and resets it on integrated mode', () => {
        const media = store();

        media.toggleMaximize();
        expect(media.isMaximized).toBe(true);

        media.setIntegratedMode(true);
        expect(media.isIntegrated).toBe(true);
        expect(media.isMaximized).toBe(false);

        media.toggleMaximize();
        expect(media.isMaximized).toBe(false);

        media.setIntegratedMode(false);
        media.setDockMode(true, false);
        media.toggleMaximize();
        expect(media.isMaximized).toBe(false);
    });

    it('toggles the playlist, open state and collapsed state', () => {
        const media = store();

        media.togglePlaylist();
        expect(media.isPlaylistOpen).toBe(true);
        media.togglePlaylist();
        expect(media.isPlaylistOpen).toBe(false);

        media.setOpen(false);
        expect(media.isOpen).toBe(false);
        media.setOpen(true);
        expect(media.isOpen).toBe(true);

        media.toggleCollapse();
        expect(media.isCollapsed).toBe(true);
        media.toggleCollapse();
        expect(media.isCollapsed).toBe(false);
    });

    it('clamps dimensions to their minimum sizes', () => {
        const media = store();

        media.updateDimensions(120, 40);
        expect(media.dimensions).toEqual({ width: 300, height: 150 });

        media.updateDimensions(640, 360);
        expect(media.dimensions).toEqual({ width: 640, height: 360 });
    });

    it('clamps positions inside the viewport', () => {
        const media = store();
        media.updateDimensions(400, 300);

        media.updatePosition(-50, -10);
        expect(media.windowPos).toEqual({ left: 0, top: 0 });

        media.updatePosition(5000, 5000);
        expect(media.windowPos).toEqual({
            left: window.innerWidth - 400,
            top: window.innerHeight - 30,
        });
    });

    it('cycles through all size modes by default and syncs maximize', () => {
        const media = store();

        media.cycleSize();
        expect(media.sizeMode).toBe('theater');
        expect(media.isMaximized).toBe(false);

        media.cycleSize();
        expect(media.sizeMode).toBe('full');
        expect(media.isMaximized).toBe(true);

        media.cycleSize();
        expect(media.sizeMode).toBe('mini');
        expect(media.isMaximized).toBe(false);

        media.cycleSize();
        expect(media.sizeMode).toBe('standard');
    });

    it('cycles only the allowed modes in the studio and falls back to the first mode', () => {
        const media = store();
        media.sizeMode = 'theater';

        media.cycleSize(['mini', 'standard']);
        expect(media.sizeMode).toBe('mini');

        media.cycleSize(['mini', 'standard']);
        expect(media.sizeMode).toBe('standard');

        media.cycleSize(['mini', 'standard']);
        expect(media.sizeMode).toBe('mini');
    });

    it('resets the layout for the loaded media type', () => {
        const media = store();
        media.type = 'audio';
        media.updatePosition(500, 400);
        media.updateDimensions(700, 500);
        media.sizeMode = 'full';
        media.isMaximized = true;
        media.isCollapsed = true;

        media.resetLayout();

        expect(media.windowPos).toEqual({ left: 20, top: 130 });
        expect(media.dimensions).toEqual({ width: 500, height: 240 });
        expect(media.sizeMode).toBe('standard');
        expect(media.isMaximized).toBe(false);
        expect(media.isCollapsed).toBe(false);

        media.type = 'video';
        media.resetLayout();
        expect(media.dimensions).toEqual({ width: 500, height: 480 });
    });
});

describe('mediaStore media and segments', () => {
    it('loads media metadata, type, segments and auto-sizes the height', () => {
        const media = store();
        const segments = [{ id: 'seg-1', slug: 'intro', start: 5, title: 'Intro' }];

        media.loadMedia({ title: 'Lesson', duration: 120 }, 'audio', segments);

        expect(media.currentMedia).toEqual({ title: 'Lesson', duration: 120 });
        expect(media.type).toBe('audio');
        expect(media.segments).toEqual(segments);
        expect(media.dimensions.height).toBe(240);

        media.loadMedia({ title: 'Clip' }, 'video');
        expect(media.type).toBe('video');
        expect(media.segments).toEqual([]);
        expect(media.dimensions.height).toBe(480);
    });

    it('records seek requests with numeric time and timestamp', () => {
        const media = store();
        vi.spyOn(Date, 'now').mockReturnValue(123456);

        media.requestSeek('42.5', true);

        expect(media.seekRequest).toEqual({ time: 42.5, showGuide: true, timestamp: 123456 });
    });

    it('tracks playback time and trusts a positive live duration', () => {
        const media = store();
        const currentMedia = { title: 'Lesson', duration: 10 };
        media.currentMedia = currentMedia;

        media.setCurrentTime({ currentTime: 12, duration: 90 });
        expect(media.currentTime).toBe(12);
        expect(media.mediaDuration).toBe(90);
        expect(media.currentMedia?.duration).toBe(90);

        media.setCurrentTime({ currentTime: 30, duration: 0 });
        expect(media.currentTime).toBe(30);
        expect(media.mediaDuration).toBe(90);

        media.setCurrentTime(5);
        expect(media.currentTime).toBe(5);
        media.setCurrentTime('not-a-number' as unknown as number);
        expect(media.currentTime).toBe(0);
    });

    it('sets the duration only for positive finite values', () => {
        const media = store();
        media.currentMedia = { title: 'Lesson', duration: 10 };

        media.setDuration(75);

        expect(media.mediaDuration).toBe(75);
        expect(media.currentMedia).toEqual({ title: 'Lesson', duration: 75 });

        media.setDuration(0);
        media.setDuration(-5);
        media.setDuration(Number.NaN);
        expect(media.mediaDuration).toBe(75);
    });

    it('adds segments sorted by start time and optionally activates them', () => {
        const media = store();
        vi.spyOn(Date, 'now').mockReturnValue(1000);

        const second = media.addSegment({ id: 'seg-2', title: 'Second', start: 30 }, { setActive: false });
        expect(media.activeSegmentSlug).toBeNull();
        expect(second.slug).toBe('seg-1000');

        media.addSegment({ id: 'seg-1', title: 'First', start: '10' });

        expect(media.segments.map((segment) => segment.title)).toEqual(['First', 'Second']);
        expect(media.activeSegmentSlug).toBe('seg-1000');

        media.addSegment({ id: 'seg-0', slug: 'custom', title: 'Zero', start: 0 });
        expect(media.activeSegmentSlug).toBe('custom');
        expect(media.segments.map((segment) => segment.title)).toEqual(['Zero', 'First', 'Second']);
    });

    it('removes segments by id or slug and ignores empty identifiers', () => {
        const media = store();
        media.segments = [
            { id: 'id-1', slug: 'first' },
            { id: 'id-2', slug: 'second' },
            { id: 0, slug: 'third' },
        ];

        media.removeSegment('');
        media.removeSegment(null);
        media.removeSegment(undefined);
        expect(media.segments).toHaveLength(3);

        media.removeSegment('first');
        expect(media.segments.map((segment) => segment.slug)).toEqual(['second', 'third']);

        media.removeSegment('id-2');
        expect(media.segments.map((segment) => segment.slug)).toEqual(['third']);
    });

    it('updates a segment by id or slug, merges fields and re-sorts', () => {
        const media = store();
        media.segments = [
            { id: 'seg-1', slug: 'one', title: 'One', start: 10, end: 20 },
            { id: 'seg-2', slug: 'two', title: 'Two', start: 30, end: 40 },
        ];

        media.updateSegment({ id: 'seg-1', title: 'Renamed', start: 35 });
        expect(media.segments.map((segment) => segment.title)).toEqual(['Two', 'Renamed']);
        expect(media.segments[1]).toMatchObject({ id: 'seg-1', slug: 'one', end: 20, start: 35 });

        media.segments = [{ slug: 'two', title: 'Two', start: 30 }];
        media.updateSegment({ slug: 'two', label: 'Second' });
        expect(media.segments[0].label).toBe('Second');

        media.updateSegment({ id: 'missing', title: 'Nope' });
        expect(media.segments).toHaveLength(1);
        expect(media.segments[0].title).toBe('Two');
    });

    it('sets the active segment explicitly', () => {
        const media = store();

        media.setActiveSegment('intro');
        expect(media.activeSegmentSlug).toBe('intro');
        media.setActiveSegment(null);
        expect(media.activeSegmentSlug).toBeNull();
    });

    it('formats and parses media times', () => {
        const media = store();

        expect(media.formatTime(0)).toBe('00:00');
        expect(media.formatTime(5)).toBe('0:05');
        expect(media.formatTime(Number.NaN)).toBe('00:00');
        expect(media.formatTime(65)).toBe('1:05');
        expect(media.formatTime(3661)).toBe('1:01:01');

        expect(media.parseTime('1:30')).toBe(90);
        expect(media.parseTime('01:02:03')).toBe(3723);
        expect(media.parseTime('45')).toBe(45);
        expect(media.parseTime('')).toBe(0);
        expect(media.parseTime(null)).toBe(0);
    });

    it('rejects malformed, negative and overflowing media times', () => {
        const media = store();

        expect(media.parseTime('   ')).toBe(0);
        expect(media.parseTime(undefined)).toBe(0);
        expect(media.parseTime(' 1:30 ')).toBe(90);
        expect(media.parseTime('01:02')).toBe(62);

        for (const value of [
            'abc',
            '-5',
            '1:99',
            '1:60',
            '1:60:00',
            '1:00:99',
            '1::2',
            '1:',
            ':30',
            '1.5',
            '1:2:3:4',
        ]) {
            expect(media.parseTime(value), value).toBeNaN();
        }

        expect(media.parseTime('999999999999999999999999999999999999')).toBeNaN();
        expect(media.parseTime(42 as unknown as string)).toBe(0);
    });

    it('guards non-finite and negative formatTime inputs without wrapping hours', () => {
        const media = store();

        expect(media.formatTime(Number.NaN)).toBe('00:00');
        expect(media.formatTime(Number.POSITIVE_INFINITY)).toBe('00:00');
        expect(media.formatTime(Number.NEGATIVE_INFINITY)).toBe('00:00');
        expect(media.formatTime(-5)).toBe('00:00');
        expect(media.formatTime(-0.5)).toBe('00:00');
        expect(media.formatTime(90000)).toBe('25:00:00');
        expect(media.formatTime(3600)).toBe('1:00:00');
        expect(media.formatTime('65')).toBe('1:05');
    });
});

describe('mediaStore drag and resize', () => {
    it('drags a floating window and clamps it while moving', () => {
        const media = store();
        const target = windowTarget();
        const event = { target, clientX: 120, clientY: 150 } as unknown as MouseEvent;

        media.updateDimensions(400, 300);
        media.startDrag(event);

        expect(media.isDragging).toBe(true);
        expect(media.isResizing).toBe(false);

        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 320, clientY: 350 }));
        expect(media.windowPos).toEqual({ left: 300, top: 320 });

        window.dispatchEvent(new MouseEvent('mouseup'));
        expect(media.isDragging).toBe(false);

        const before = media.windowPos;
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 10, clientY: 10 }));
        expect(media.windowPos).toEqual(before);
    });

    it('ignores drag and resize startup while docked, integrated or maximized', () => {
        const media = store();
        const target = windowTarget();
        const event = { target, clientX: 120, clientY: 150 } as unknown as MouseEvent;

        media.setDockMode(true, false);
        media.startDrag(event);
        expect(media.isDragging).toBe(false);
        media.cancelDrag();
        media.setDockMode(false, false);

        media.setIntegratedMode(true);
        media.startDrag(event);
        expect(media.isDragging).toBe(false);
        media.cancelDrag();
        media.setIntegratedMode(false);

        media.isMaximized = true;
        media.startResize(event, 'se');
        expect(media.isResizing).toBe(false);
    });

    it('resizes east, south and south-east edges with minimum sizes', () => {
        const media = store();
        const target = windowTarget();
        media.updateDimensions(500, 400);
        media.windowPos = { left: 100, top: 100 };

        const resizeTarget = windowTarget(rect(500, 400, 100, 100));
        media.startResize({ target: resizeTarget, clientX: 100, clientY: 100 } as unknown as MouseEvent, 'se');
        expect(media.isResizing).toBe(true);

        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 150, clientY: 120 }));
        expect(media.dimensions).toEqual({ width: 550, height: 420 });

        window.dispatchEvent(new MouseEvent('mousemove', { clientX: -500, clientY: -500 }));
        expect(media.dimensions).toEqual({ width: 300, height: 150 });

        window.dispatchEvent(new MouseEvent('mouseup'));
        expect(media.isResizing).toBe(false);

        media.startResize({ target: resizeTarget, clientX: 100, clientY: 100 } as unknown as MouseEvent, 'e');
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 220, clientY: 300 }));
        expect(media.dimensions).toEqual({ width: 620, height: 150 });
        media.cancelResize();
        expect(media.isResizing).toBe(false);
    });

    it('uses pointer listeners and best-effort capture for pointer events', () => {
        const media = store();
        const target = windowTarget();
        const setPointerCapture = vi.fn();
        const releasePointerCapture = vi.fn();
        const event = {
            target,
            clientX: 120,
            clientY: 150,
            pointerId: 7,
        } as unknown as PointerEvent;
        const captureTarget = target as unknown as {
            setPointerCapture: typeof setPointerCapture;
            releasePointerCapture: typeof releasePointerCapture;
        };
        captureTarget.setPointerCapture = setPointerCapture;
        captureTarget.releasePointerCapture = releasePointerCapture;

        media.startDrag(event);

        expect(setPointerCapture).toHaveBeenCalledWith(7);

        window.dispatchEvent(new MouseEvent('pointermove', { clientX: 150, clientY: 180 }));
        expect(media.windowPos).toEqual({ left: 130, top: 150 });

        window.dispatchEvent(new MouseEvent('pointerup'));
        expect(media.isDragging).toBe(false);
        expect(releasePointerCapture).toHaveBeenCalledWith(7);
    });

    it('cancels active drag before starting a resize', () => {
        const media = store();
        const target = windowTarget();
        const event = { target, clientX: 120, clientY: 150 } as unknown as MouseEvent;

        media.startDrag(event);
        expect(media.isDragging).toBe(true);

        media.startResize(event, 'se');
        expect(media.isDragging).toBe(false);
        expect(media.isResizing).toBe(true);
        media.cancelResize();
    });
});
