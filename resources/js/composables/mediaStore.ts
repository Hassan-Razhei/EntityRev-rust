// ─── Media store ──────────────────────────────────────────────────────────
// Pinia-free port of the reference MediaStore: the floating media window,
// playback mirror and segment list used by the studio player.

import { computed, ref } from 'vue';

import { createStore } from './store';

export interface MediaWindowPosition {
    left: number;
    top: number;
}

export interface MediaWindowDimensions {
    width: number;
    height: number;
}

/** The media object loaded into the player. */
export interface MediaItem {
    title?: string;
    subtitle?: string | null;
    copy_symbol?: string | null;
    poster?: string;
    duration?: number;
    [key: string]: unknown;
}

/** A playable segment (audio/video) with optional metadata. */
export interface MediaSegment {
    id?: string | number;
    slug?: string;
    start?: number | string;
    end?: number | string;
    title?: string;
    label?: string;
    text?: string;
    [key: string]: unknown;
}

export type MediaType = 'audio' | 'video';

export type MediaSizeMode = 'mini' | 'standard' | 'theater' | 'full';

export interface SeekRequest {
    time: number;
    showGuide: boolean;
    timestamp?: number;
}

export interface MediaTimeUpdate {
    currentTime?: number;
    duration?: number;
}

function createMediaStore() {
    // --- Window State ---
    const isDocked = ref(false); // Sidebar dock
    const isIntegrated = ref(false); // Text-wrap mode
    const isMaximized = ref(false);
    const isPlaylistOpen = ref(false);
    const isOpen = ref(true); // Central player visibility state
    const isCollapsed = ref(false); // Minimized to header-only bar
    const sizeMode = ref<MediaSizeMode>('standard'); // 'mini' | 'standard' | 'theater' | 'full'

    // Position & Dimensions
    const windowPos = ref<MediaWindowPosition>({ left: 343, top: 150 });
    const dimensions = ref<MediaWindowDimensions>({ width: 500, height: 480 }); // Default for Video

    // --- Media State ---
    const currentMedia = ref<MediaItem | null>(null); // The media object (title, poster, etc.)
    const segments = ref<MediaSegment[]>([]);
    const activeSegmentSlug = ref<string | null>(null);
    const type = ref<MediaType>('video'); // 'audio' | 'video'
    const currentTime = ref(0); // Time Capture
    const mediaDuration = ref(0); // Live Validation
    const seekRequest = ref<SeekRequest>({ time: 0, showGuide: false }); // Seek request

    // --- Actions: Window ---
    const setDockMode = (docked: boolean, integrated: boolean) => {
        isDocked.value = docked;
        isIntegrated.value = integrated;
    };

    const togglePlaylist = () => {
        isPlaylistOpen.value = !isPlaylistOpen.value;
    };

    const updatePosition = (left: number, top: number) => {
        if (typeof window === 'undefined') {
            windowPos.value = { left: Math.max(0, left), top: Math.max(0, top) };

            return;
        }

        // Simple clamping to ensure visibility
        const safeLeft = Math.min(Math.max(0, left), window.innerWidth - (dimensions.value.width || 300));
        const safeTop = Math.min(Math.max(0, top), window.innerHeight - 30); // 30 = header height approx

        windowPos.value = { left: safeLeft, top: safeTop };
    };

    const updateDimensions = (width: number, height: number) => {
        // Enforce minimums
        dimensions.value = {
            width: Math.max(300, width),
            height: Math.max(150, height),
        };
    };

    const setIntegratedMode = (status: boolean) => {
        isIntegrated.value = status;

        // Reset specialized states if needed
        if (status) {
            isMaximized.value = false;
        }
    };

    // --- Actions: Media ---
    const loadMedia = (
        mediaData: MediaItem | null,
        mediaType: MediaType = 'video',
        segmentData: MediaSegment[] = [],
    ) => {
        currentMedia.value = mediaData;
        type.value = mediaType;
        segments.value = segmentData;

        // Auto-sizing logic
        if (mediaType === 'audio') {
            dimensions.value.height = 240;
        } else {
            dimensions.value.height = 480;
        }
    };

    const requestSeek = (time: number | string, showGuide = false) => {
        seekRequest.value = { time: Number(time), showGuide, timestamp: Date.now() };
    };

    const setActiveSegment = (slug: string | null) => {
        activeSegmentSlug.value = slug;
    };

    const setCurrentTime = (data: number | MediaTimeUpdate) => {
        // Robust handling: can accept a number (compatibility) or object (sync)
        if (typeof data === 'object' && data !== null) {
            currentTime.value = Number(data.currentTime) || 0;
            if (data.duration && Number(data.duration) > 0) {
                // Trust the live duration as the source of truth.
                mediaDuration.value = Number(data.duration);
                if (currentMedia.value) {
                    currentMedia.value.duration = mediaDuration.value;
                }
            }
        } else {
            currentTime.value = Number(data) || 0;
        }
    };

    const setDuration = (seconds: number | string) => {
        const val = Number(seconds);
        if (isNaN(val) || val <= 0) return;

        // Trust the live player duration as the source of truth.
        mediaDuration.value = val;

        if (currentMedia.value) {
            // Use spread to ensure Vue reactivity triggers
            currentMedia.value = { ...currentMedia.value, duration: val };
        }
    };

    // --- Actions: Window Interactions ---
    const isDragging = ref(false);
    const dragOffset = ref({ x: 0, y: 0 });
    let activeDragCleanup: (() => void) | null = null;

    const cancelDrag = () => {
        const cleanup = activeDragCleanup;
        activeDragCleanup = null;
        cleanup?.();
        isDragging.value = false;
    };

    const startDrag = (event: MouseEvent | PointerEvent) => {
        cancelDrag();
        cancelResize();

        if (isDocked.value || isIntegrated.value || isMaximized.value) return;
        if (typeof window === 'undefined') return;

        const target = event.target as HTMLElement | null;
        const rect = target?.closest?.('.pot-window-v2')?.getBoundingClientRect();
        if (!rect) return;

        isDragging.value = true;

        dragOffset.value = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
        };

        const pointerId = 'pointerId' in event && typeof event.pointerId === 'number' ? event.pointerId : null;
        const captureTarget = pointerId !== null ? (event.target as HTMLElement | null) : null;

        if (captureTarget?.setPointerCapture && pointerId !== null) {
            try {
                captureTarget.setPointerCapture(pointerId);
            } catch {
                // Pointer capture is best-effort; window listeners still work.
            }
        }

        const moveEvent = pointerId !== null ? 'pointermove' : 'mousemove';
        const stopEvent = pointerId !== null ? 'pointerup' : 'mouseup';
        const cancelEvent = pointerId !== null ? 'pointercancel' : 'blur';

        const onDrag: EventListener = (rawEvent) => {
            if (!isDragging.value) return;
            const move = rawEvent as MouseEvent;
            updatePosition(move.clientX - dragOffset.value.x, move.clientY - dragOffset.value.y);
        };

        const stopDrag = () => {
            isDragging.value = false;
            window.removeEventListener(moveEvent, onDrag);
            window.removeEventListener(stopEvent, stopDrag);
            window.removeEventListener(cancelEvent, stopDrag);
            window.removeEventListener('blur', stopDrag);

            if (pointerId !== null && captureTarget?.releasePointerCapture) {
                try {
                    captureTarget.releasePointerCapture(pointerId);
                } catch {
                    // The pointer may already be released.
                }
            }

            if (activeDragCleanup === stopDrag) {
                activeDragCleanup = null;
            }
        };

        activeDragCleanup = stopDrag;
        window.addEventListener(moveEvent, onDrag);
        window.addEventListener(stopEvent, stopDrag);
        window.addEventListener(cancelEvent, stopDrag);
        window.addEventListener('blur', stopDrag);
    };

    const isResizing = ref(false);
    const resizeDirection = ref('se');
    const resizeStart = ref({ x: 0, y: 0, w: 0, h: 0 });
    let activeResizeCleanup: (() => void) | null = null;

    const cancelResize = () => {
        const cleanup = activeResizeCleanup;
        activeResizeCleanup = null;
        cleanup?.();
        isResizing.value = false;
    };

    const startResize = (event: MouseEvent | PointerEvent, dir = 'se') => {
        cancelDrag();
        cancelResize();

        if (isMaximized.value) return;
        if (typeof window === 'undefined') return;

        const target = event.target as HTMLElement | null;
        const rect = target?.closest?.('.pot-window-v2')?.getBoundingClientRect();
        if (!rect) return;

        isResizing.value = true;
        resizeDirection.value = dir;

        resizeStart.value = {
            x: event.clientX,
            y: event.clientY,
            w: rect.width,
            h: rect.height,
        };

        const pointerId = 'pointerId' in event && typeof event.pointerId === 'number' ? event.pointerId : null;
        const captureTarget = pointerId !== null ? (event.target as HTMLElement | null) : null;

        if (captureTarget?.setPointerCapture && pointerId !== null) {
            try {
                captureTarget.setPointerCapture(pointerId);
            } catch {
                // Pointer capture is best-effort; window listeners still work.
            }
        }

        const moveEvent = pointerId !== null ? 'pointermove' : 'mousemove';
        const stopEvent = pointerId !== null ? 'pointerup' : 'mouseup';
        const cancelEvent = pointerId !== null ? 'pointercancel' : 'blur';

        const onResize: EventListener = (rawEvent) => {
            if (!isResizing.value) return;

            const move = rawEvent as MouseEvent;
            const dx = move.clientX - resizeStart.value.x;
            const dy = move.clientY - resizeStart.value.y;

            let newWidth = dimensions.value.width;
            let newHeight = dimensions.value.height;

            if (resizeDirection.value.includes('e')) {
                newWidth = Math.max(300, resizeStart.value.w + dx);
            }
            if (resizeDirection.value.includes('s')) {
                newHeight = Math.max(150, resizeStart.value.h + dy);
            }

            updateDimensions(newWidth, newHeight);
        };

        const stopResize = () => {
            isResizing.value = false;
            window.removeEventListener(moveEvent, onResize);
            window.removeEventListener(stopEvent, stopResize);
            window.removeEventListener(cancelEvent, stopResize);
            window.removeEventListener('blur', stopResize);

            if (pointerId !== null && captureTarget?.releasePointerCapture) {
                try {
                    captureTarget.releasePointerCapture(pointerId);
                } catch {
                    // The pointer may already be released.
                }
            }

            if (activeResizeCleanup === stopResize) {
                activeResizeCleanup = null;
            }
        };

        activeResizeCleanup = stopResize;
        window.addEventListener(moveEvent, onResize);
        window.addEventListener(stopEvent, stopResize);
        window.addEventListener(cancelEvent, stopResize);
        window.addEventListener('blur', stopResize);
    };

    const toggleMaximize = () => {
        if (isDocked.value || isIntegrated.value) return;
        isMaximized.value = !isMaximized.value;
    };

    const setOpen = (status: boolean) => {
        isOpen.value = status;
    };

    const toggleCollapse = () => {
        isCollapsed.value = !isCollapsed.value;
    };

    const resetLayout = () => {
        // Reset to default starting position (Top-Left for RTL context)
        windowPos.value = { left: 20, top: 130 };

        // Reset dimensions based on type (Ensure store is synced)
        const isAudio = type.value === 'audio';
        dimensions.value = {
            width: 500,
            height: isAudio ? 240 : 480,
        };

        // Reset modes (Force safe modes)
        sizeMode.value = 'standard';
        isMaximized.value = false;
        isCollapsed.value = false;
    };

    const cycleSize = (allowedModes: MediaSizeMode[] = ['mini', 'standard', 'theater', 'full']) => {
        const currentIndex = allowedModes.indexOf(sizeMode.value);
        const nextIndex = (currentIndex + 1) % allowedModes.length;
        sizeMode.value = allowedModes[nextIndex];

        // Sync legacy isMaximized for backward compatibility if needed
        isMaximized.value = sizeMode.value === 'full';
    };

    const formatTime = (seconds: number | string | null | undefined): string => {
        const value = Number(seconds);

        if (!Number.isFinite(value) || value <= 0) return '00:00';

        const total = Math.floor(value);
        const hh = Math.floor(total / 3600);
        const mm = Math.floor((total % 3600) / 60);
        const ss = (total % 60).toString().padStart(2, '0');

        if (hh > 0) {
            return `${hh}:${mm.toString().padStart(2, '0')}:${ss}`;
        }

        return `${mm}:${ss}`;
    };

    const parseTime = (timeStr: string | null | undefined): number => {
        if (!timeStr || typeof timeStr !== 'string') return 0;

        const trimmed = timeStr.trim();

        if (!trimmed) return 0;

        if (!/^(\d+):(\d{1,2}):(\d{1,2})$|^(\d+):(\d{1,2})$|^(\d+)$/.test(trimmed)) return NaN;

        const parts = trimmed.split(':').map(Number);
        let total: number;

        if (parts.length === 3) {
            const [hours, minutes, seconds] = parts;

            if (minutes >= 60 || seconds >= 60) return NaN;

            total = hours * 3600 + minutes * 60 + seconds;
        } else if (parts.length === 2) {
            const [minutes, seconds] = parts;

            if (seconds >= 60) return NaN;

            total = minutes * 60 + seconds;
        } else {
            total = parts[0] ?? NaN;
        }

        return Number.isSafeInteger(total) ? total : NaN;
    };

    const addSegment = (
        segData: MediaSegment,
        options: { setActive?: boolean } = { setActive: true },
    ): MediaSegment => {
        const newSeg: MediaSegment = {
            ...segData,
            slug: segData.slug || `seg-${Date.now()}`,
        };
        // Add and sort chronologically
        const newSegments = [...segments.value, newSeg];
        newSegments.sort((a, b) => (Number(a.start) || 0) - (Number(b.start) || 0));
        segments.value = newSegments;

        if (options.setActive) {
            activeSegmentSlug.value = newSeg.slug ?? null;
        }

        return newSeg;
    };

    const removeSegment = (identifier: string | number | null | undefined) => {
        if (!identifier) {
            return;
        }

        segments.value = segments.value.filter(
            (segment) => (segment.id || segment.slug) !== identifier && segment.slug !== identifier,
        );
    };

    const updateSegment = (updatedSeg: MediaSegment) => {
        // Find and update the segment
        const index = segments.value.findIndex((s) => (s.id || s.slug) === (updatedSeg.id || updatedSeg.slug));
        if (index !== -1) {
            // Create new array with updated segment
            const newSegments = [...segments.value];
            newSegments[index] = { ...newSegments[index], ...updatedSeg };

            // Re-sort if time changed
            newSegments.sort((a, b) => (Number(a.start) || 0) - (Number(b.start) || 0));
            segments.value = newSegments;
        }
    };

    // Computed
    const isFloating = computed(() => !isDocked.value && !isIntegrated.value);

    return createStore({
        // State
        isDocked,
        isIntegrated,
        isMaximized,
        isPlaylistOpen,
        isOpen,
        isCollapsed,
        isDragging,
        isResizing,
        sizeMode,
        windowPos,
        dimensions,
        currentMedia,
        segments,
        activeSegmentSlug,
        type,
        seekRequest,

        // Computed
        isFloating,

        // Actions
        setDockMode,
        togglePlaylist,
        updatePosition,
        updateDimensions,
        setIntegratedMode,
        loadMedia,
        startDrag,
        cancelDrag,
        startResize,
        cancelResize,
        setActiveSegment,
        toggleMaximize,
        setOpen,
        formatTime,
        cycleSize,
        toggleCollapse,
        resetLayout,
        requestSeek,
        addSegment,
        removeSegment,
        updateSegment,
        currentTime,
        mediaDuration,
        setCurrentTime,
        setDuration,
        parseTime,
    });
}

export type MediaStore = ReturnType<typeof createMediaStore>;

let mediaStore: MediaStore | null = null;

/** The single media store shared by the studio player and editors. */
export function useMediaStore(): MediaStore {
    if (!mediaStore) {
        mediaStore = createMediaStore();
    }

    return mediaStore;
}
