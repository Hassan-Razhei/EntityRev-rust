// ─── Media element composable ─────────────────────────────────────────────
// Port of the reference Player's useMedia composable: HTML5 media element
// events, mute/volume, bounded time updates and seek bookkeeping.

import { onUnmounted, ref, watch, type Ref } from 'vue';

/** Minimum interval between timeupdate-driven state updates. */
export const TIME_UPDATE_INTERVAL_MS = 250;

export interface MediaTimeUpdate {
    currentTime: number;
    duration: number;
}

export interface MediaEvents {
    timeupdate?: (data: MediaTimeUpdate) => void;
    ready?: () => void;
    ended?: () => void;
}

/** The media element may arrive as a ref, a nested ref or the element itself. */
export type MediaElementSource =
    | HTMLMediaElement
    | Ref<HTMLMediaElement | null | undefined>
    | { value: HTMLMediaElement | null | Ref<HTMLMediaElement | null> }
    | null
    | undefined;

export interface LoopRange {
    start: number | null;
    end: number | null;
    active: boolean;
}

/** Format seconds as mm:ss, or hh:mm:ss past an hour. */
export function formatMediaTime(seconds: number | null | undefined): string {
    if (!seconds || Number.isNaN(seconds)) {
        return '00:00';
    }

    const date = new Date(seconds * 1000);
    const hh = date.getUTCHours();
    const mm = date.getUTCMinutes();
    const ss = date.getUTCSeconds().toString().padStart(2, '0');

    return hh ? `${hh}:${mm.toString().padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

/** Parse HH:MM:SS, MM:SS or raw seconds; NaN for malformed values. */
export function parseMediaTime(value: string | null | undefined): number {
    if (!value) {
        return NaN;
    }

    const trimmed = value.trim();
    const pattern = /^(\d+):(\d{1,2}):(\d{1,2})$|^(\d+):(\d{1,2})$|^(\d+)$/;

    if (!pattern.test(trimmed)) {
        return NaN;
    }

    const parts = trimmed.split(':').map(Number);

    if (parts.length === 3) {
        const [hours, minutes, seconds] = parts;

        if (minutes >= 60 || seconds >= 60) {
            return NaN;
        }

        return hours * 3600 + minutes * 60 + seconds;
    }

    if (parts.length === 2) {
        const [minutes, seconds] = parts;

        if (seconds >= 60) {
            return NaN;
        }

        return minutes * 60 + seconds;
    }

    return parts[0] ?? NaN;
}

export function useMedia(mediaRef: MediaElementSource, events: MediaEvents = {}) {
    const isPlaying = ref(false);
    const isMuted = ref(false);
    const isWaiting = ref(false);
    const currentTime = ref(0);
    const duration = ref(0);
    const volume = ref(1);
    const playbackRate = ref(1);
    const buffered = ref(0);
    const lastAudibleVolume = ref(1);
    const loopRange = ref<LoopRange>({ start: null, end: null, active: false });

    /** Unwrap a ref, a nested ref or a plain element. */
    const getMediaEl = (): HTMLMediaElement | null => {
        let source: unknown = mediaRef;

        for (let depth = 0; depth < 2 && source && typeof source === 'object' && 'value' in source; depth += 1) {
            source = (source as { value: unknown }).value;
        }

        return (source as HTMLMediaElement | null) ?? null;
    };

    // Throttle timeupdate-driven work to keep playback updates cheap.
    let lastTimeUpdateAt = 0;

    // Track timers scheduled by this composable so they can be cleared on unmount.
    const pendingTimers = new Set<ReturnType<typeof setTimeout>>();
    const scheduleTimer = (fn: () => void, delay: number): ReturnType<typeof setTimeout> => {
        const id = setTimeout(() => {
            pendingTimers.delete(id);
            fn();
        }, delay);
        pendingTimers.add(id);

        return id;
    };

    // Core methods
    const play = (): void => {
        void getMediaEl()?.play();
    };

    const pause = (): void => {
        getMediaEl()?.pause();
    };

    const togglePlay = (): void => {
        const el = getMediaEl();

        if (!el) {
            return;
        }

        if (!el.paused) {
            pause();
        } else {
            play();
        }
    };

    // Seek bookkeeping: every seek invalidates fallbacks queued by older seeks.
    let seekGeneration = 0;
    let pendingSeekTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelPendingSeek: (() => void) | null = null;

    const clearPendingSeekFallback = (): void => {
        if (pendingSeekTimer !== null) {
            clearTimeout(pendingSeekTimer);
            pendingTimers.delete(pendingSeekTimer);
            pendingSeekTimer = null;
        }

        if (cancelPendingSeek !== null) {
            cancelPendingSeek();
            cancelPendingSeek = null;
        }
    };

    const seek = (time: number): void => {
        seekGeneration += 1;
        const generation = seekGeneration;

        clearPendingSeekFallback();

        const el = getMediaEl();

        if (!el) {
            return;
        }

        const t = Math.max(0, Math.min(time, duration.value || el.duration || Infinity));

        // Check if the media is ready for seeking.
        if (el.readyState < 2) {
            // Queue the seek for when metadata is loaded.
            const onCanSeek = (): void => {
                el.removeEventListener('loadedmetadata', onCanSeek);
                el.removeEventListener('canplay', onCanSeek);

                if (generation !== seekGeneration) {
                    return;
                }

                seek(time);
            };
            el.addEventListener('loadedmetadata', onCanSeek, { once: true });
            el.addEventListener('canplay', onCanSeek, { once: true });
            cancelPendingSeek = () => {
                el.removeEventListener('loadedmetadata', onCanSeek);
                el.removeEventListener('canplay', onCanSeek);
            };

            return;
        }

        // Check if we have any seekable data.
        if (el.seekable && el.seekable.length > 0) {
            const seekableStart = el.seekable.start(0);
            const seekableEnd = el.seekable.end(el.seekable.length - 1);

            // If the target is outside the seekable range, wait for more data.
            if (t < seekableStart || t > seekableEnd) {
                const onProgress = (): void => {
                    if (generation !== seekGeneration) {
                        return;
                    }

                    if (el.seekable.length > 0) {
                        const newEnd = el.seekable.end(el.seekable.length - 1);

                        if (t <= newEnd) {
                            clearPendingSeekFallback();
                            seek(time);
                        }
                    }
                };
                el.addEventListener('progress', onProgress, { once: true });
                cancelPendingSeek = () => {
                    el.removeEventListener('progress', onProgress);
                };

                // Track the fallback so a newer seek can cancel it before it fires.
                pendingSeekTimer = scheduleTimer(() => {
                    pendingSeekTimer = null;
                    el.removeEventListener('progress', onProgress);

                    if (generation !== seekGeneration) {
                        return;
                    }

                    cancelPendingSeek = null;

                    try {
                        el.currentTime = t;
                        currentTime.value = t;
                    } catch {
                        // Ignore errors on the fallback.
                    }
                }, 500);

                return;
            }
        } else if (el.duration && el.duration > 0) {
            // No seekable ranges yet, but we have a duration: wait for canplay.
            const onCanPlay = (): void => {
                el.removeEventListener('canplay', onCanPlay);

                if (generation !== seekGeneration) {
                    return;
                }

                seek(time);
            };
            el.addEventListener('canplay', onCanPlay, { once: true });
            cancelPendingSeek = () => {
                el.removeEventListener('canplay', onCanPlay);
            };

            return;
        }

        // All checks passed, perform the seek.
        try {
            el.currentTime = t;
            currentTime.value = t;
        } catch {
            // The element may not have loaded its metadata yet.
        }
    };

    const skip = (seconds: number): void => {
        seek(currentTime.value + seconds);
    };

    const setVolume = (value: number): void => {
        const el = getMediaEl();

        if (!el) {
            return;
        }

        const next = Math.max(0, Math.min(value, 1));
        el.volume = next;
        el.muted = next === 0;
        volume.value = next;
        isMuted.value = next === 0;

        if (next > 0) {
            lastAudibleVolume.value = next;
        }
    };

    const toggleMute = (): void => {
        const el = getMediaEl();

        if (!el) {
            return;
        }

        if (el.muted || el.volume === 0) {
            setVolume(lastAudibleVolume.value || 1);
        } else {
            lastAudibleVolume.value = el.volume;
            setVolume(0);
        }
    };

    const setPlaybackRate = (rate: number): void => {
        const el = getMediaEl();

        if (!el) {
            return;
        }

        el.playbackRate = rate;
        playbackRate.value = rate;
    };

    const toggleLoopPoint = (): void => {
        const time = currentTime.value;
        const el = getMediaEl();

        if (loopRange.value.start === null) {
            loopRange.value.start = time;
        } else if (loopRange.value.end === null) {
            if (time > loopRange.value.start) {
                loopRange.value.end = time;
                loopRange.value.active = true;

                if (el) {
                    el.currentTime = loopRange.value.start;
                    void el.play();
                }
            } else {
                loopRange.value.start = time;
            }
        } else {
            loopRange.value = { start: null, end: null, active: false };
        }
    };

    // Event handlers
    const updateState = (): void => {
        const el = getMediaEl();

        if (el) {
            isPlaying.value = !el.paused;
        }
    };
    const onWaiting = (): void => {
        isWaiting.value = true;
    };
    const onPlaying = (): void => {
        isWaiting.value = false;
        isPlaying.value = true;
    };

    const onTimeUpdate = (): void => {
        const el = getMediaEl();

        if (!el) {
            return;
        }

        const time = el.currentTime;

        // Loop enforcement must never be throttled.
        if (loopRange.value.active && loopRange.value.end !== null && time >= loopRange.value.end) {
            el.currentTime = loopRange.value.start ?? 0;
        }

        const now = Date.now();

        if (now - lastTimeUpdateAt < TIME_UPDATE_INTERVAL_MS) {
            return;
        }

        lastTimeUpdateAt = now;
        currentTime.value = time;
        events.timeupdate?.({ currentTime: currentTime.value, duration: duration.value });
    };

    const onLoadedMetadata = (): void => {
        const el = getMediaEl();

        if (!el) {
            return;
        }

        duration.value = Number.isFinite(el.duration) ? el.duration : 0;
        volume.value = el.volume;
        isMuted.value = el.muted;
        events.ready?.();
    };

    const onEnded = (): void => {
        events.ended?.();
    };

    const onProgress = (): void => {
        const el = getMediaEl();

        if (el && el.buffered.length > 0) {
            const end = el.buffered.end(el.buffered.length - 1);
            buffered.value = duration.value > 0 ? (end / duration.value) * 100 : 0;
        }
    };

    // Setup & cleanup, reactive to element changes.
    const eventHandlers: Array<[string, EventListener]> = [
        ['play', updateState],
        ['pause', updateState],
        ['waiting', onWaiting],
        ['playing', onPlaying],
        ['timeupdate', onTimeUpdate],
        ['loadedmetadata', onLoadedMetadata],
        ['ended', onEnded],
        ['progress', onProgress],
    ];

    watch(
        () => getMediaEl(),
        (newEl, oldEl) => {
            seekGeneration += 1;
            clearPendingSeekFallback();

            if (oldEl) {
                eventHandlers.forEach(([event, handler]) => oldEl.removeEventListener(event, handler));
            }

            if (newEl) {
                eventHandlers.forEach(([event, handler]) => newEl.addEventListener(event, handler));

                if (newEl.readyState >= 1) {
                    onLoadedMetadata();
                }
            }
        },
        { immediate: true },
    );

    onUnmounted(() => {
        seekGeneration += 1;
        clearPendingSeekFallback();

        pendingTimers.forEach((id) => clearTimeout(id));
        pendingTimers.clear();

        const el = getMediaEl();

        if (el) {
            eventHandlers.forEach(([event, handler]) => el.removeEventListener(event, handler));
        }
    });

    return {
        isPlaying,
        isMuted,
        isWaiting,
        currentTime,
        duration,
        volume,
        playbackRate,
        buffered,
        loopRange,
        togglePlay,
        play,
        pause,
        seek,
        skip,
        setVolume,
        toggleMute,
        setPlaybackRate,
        toggleLoopPoint,
        formatTime: formatMediaTime,
    };
}
