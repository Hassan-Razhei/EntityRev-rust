<script setup lang="ts">
// ─── Media player ────────────────────────────────────────────────────────
// Floating player window for the Studio and an embedded variant for the
// audio/video pages. Window state lives in the shared media store in window
// mode; the embedded variant keeps its own state so pages never leak layout
// between each other.

import { computed, nextTick, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue';

import { useMediaStore, type MediaSegment, type MediaSizeMode, type MediaType } from '../../composables/mediaStore';
import type { EventRecordingData, RecordingSelection } from '../../composables/mediaContracts';
import { toPlayerRecordings, type PlayerRecording } from '../../composables/playerRecordings';
import { getPlayerShortcut } from '../../composables/playerShortcuts';
import { useMedia } from '../../composables/useMedia';

import PlayerControls from './PlayerControls.vue';
import PlayerHeader from './PlayerHeader.vue';
import PlayerPlaylist from './PlayerPlaylist.vue';
import ResizeHandles from './ResizeHandles.vue';
import VideoScreen from './VideoScreen.vue';

const props = withDefaults(
    defineProps<{
        src?: string | null;
        title?: string;
        subtitle?: string | null;
        type?: MediaType;
        poster?: string | null;
        segments?: MediaSegment[];
        embedded?: boolean;
        canManageSegments?: boolean;
        isStudioContext?: boolean;
        formatLabel?: string | null;
        copySymbol?: string | null;
        eventRecordings?: EventRecordingData[];
        recordingId?: string | null;
        autoplay?: boolean;
        channelsLabel?: string | null;
        sampleRateLabel?: string | null;
        durationHint?: number | null;
    }>(),
    {
        src: null,
        title: '',
        subtitle: null,
        type: 'video',
        poster: null,
        segments: () => [],
        embedded: false,
        canManageSegments: true,
        isStudioContext: false,
        formatLabel: null,
        copySymbol: null,
        eventRecordings: () => [],
        recordingId: null,
        autoplay: false,
        channelsLabel: null,
        sampleRateLabel: null,
        durationHint: null,
    },
);

const emit = defineEmits<{
    'segment-change': [segment: MediaSegment];
    ended: [];
    ready: [];
    timeupdate: [data: { currentTime: number; duration: number }];
    close: [];
    'toggle-dock': [];
    'toggle-playlist': [];
    'add-segment': [payload: { start: number; title: string }];
    'delete-segment': [segment: MediaSegment];
    'update-segment': [segment: MediaSegment];
    'navigate-full': [];
    'select-recording': [recording: RecordingSelection];
}>();

const store = useMediaStore();

const isClient = ref(false);
const windowRef = ref<HTMLElement | null>(null);
const videoScreenRef = ref<InstanceType<typeof VideoScreen> | null>(null);

const localCollapsed = ref(false);
const localPlaylistOpen = ref(false);
const localActiveSlug = ref<string | null>(null);

const isWindowMode = computed(() => !props.embedded);
const isOpen = computed(() => (props.embedded ? true : store.isOpen));
const isCollapsed = computed(() => (props.embedded ? localCollapsed.value : store.isCollapsed));
const isPlaylistOpen = computed(() => (props.embedded ? localPlaylistOpen.value : store.isPlaylistOpen));
const isFloating = computed(() => (props.embedded ? false : store.isFloating));
const activeSlug = computed(() => (props.embedded ? localActiveSlug.value : store.activeSegmentSlug));
const sizeMode = computed<MediaSizeMode>(() => (props.embedded ? 'standard' : store.sizeMode));

const setActiveSlug = (slug: string | null): void => {
    if (props.embedded) {
        localActiveSlug.value = slug;
    } else {
        store.activeSegmentSlug = slug;
    }
};

const togglePlaylist = (): void => {
    if (props.embedded) {
        localPlaylistOpen.value = !localPlaylistOpen.value;
    } else {
        store.togglePlaylist();
    }
};

const toggleCollapse = (): void => {
    if (props.embedded) {
        localCollapsed.value = !localCollapsed.value;
    } else {
        store.toggleCollapse();
    }
};

// ─── Media element ──────────────────────────────────────────────────────

const mediaElement = computed(() => videoScreenRef.value?.mediaRef ?? null);

const {
    isPlaying,
    currentTime,
    duration,
    volume,
    playbackRate,
    loopRange,
    togglePlay,
    play,
    pause,
    seek,
    setVolume,
    setPlaybackRate,
    toggleLoopPoint,
    toggleMute,
} = useMedia(mediaElement, {
    timeupdate: (data) => {
        emit('timeupdate', data);

        if (isWindowMode.value) {
            store.setCurrentTime(data);
        }
    },
    ready: () => emit('ready'),
    ended: () => emit('ended'),
});

const playerRecordings = computed(() => toPlayerRecordings(props.eventRecordings, props.type));

const handleSelectRecording = (recording: PlayerRecording): void => {
    if (recording.id === props.recordingId) {
        play();

        return;
    }

    emit('select-recording', { id: recording.id, slug: recording.slug });
};

let lastAutoplayKey: string | null = null;

const attemptAutoplay = (): void => {
    if (!props.autoplay || !props.src) {
        return;
    }

    const key = `${props.recordingId ?? ''}:${props.src}`;

    if (lastAutoplayKey === key) {
        return;
    }

    lastAutoplayKey = key;

    void nextTick(() => {
        const element = mediaElement.value;

        if (!element) {
            lastAutoplayKey = null;

            return;
        }

        if (typeof element.load === 'function') {
            element.load();
        }

        const result = element.play();

        if (result && typeof result.catch === 'function') {
            void result.catch(() => {});
        }
    });
};

watch(
    () => [props.autoplay, props.recordingId, props.src] as const,
    ([autoplay]) => {
        if (autoplay) {
            attemptAutoplay();
        } else {
            lastAutoplayKey = null;
        }
    },
);

const displayDuration = computed(() => duration.value || props.durationHint || 0);

watchEffect(() => {
    if (isWindowMode.value && duration.value > 0) {
        store.setDuration(duration.value);
    }
});

// Keep the shared playback mirror in step with seeks, not only timeupdate ticks.
watch(currentTime, (now) => {
    if (isWindowMode.value) {
        store.setCurrentTime(now);
    }
});

// External seek requests (studio toolbar, node navigation).
watch(
    () => store.seekRequest,
    (request) => {
        if (!isWindowMode.value || !request) {
            return;
        }

        const time = Number(request.time);

        if (Number.isFinite(time)) {
            seek(time);
        }
    },
);

// Keep the active segment in step with playback without hijacking navigation.
watch(currentTime, (now) => {
    if (!isPlaying.value || props.segments.length === 0) {
        return;
    }

    const found = props.segments.find((segment) => {
        const start = Number(segment.start) || 0;
        const end = Number(segment.end) || start + 10;

        return now >= start && now < end;
    });

    if (found?.slug && found.slug !== activeSlug.value) {
        setActiveSlug(found.slug);
    }
});

// ─── Window interaction ────────────────────────────────────────────────

const startDrag = (event: PointerEvent): void => {
    if (!isWindowMode.value) {
        return;
    }

    const target = event.target as HTMLElement | null;

    if (target?.closest('.win-btn') || sizeMode.value === 'full' || store.isDocked) {
        return;
    }

    store.startDrag(event);
};

const cycleSize = (): void => {
    if (!isWindowMode.value) {
        return;
    }

    const allowed: MediaSizeMode[] =
        props.isStudioContext || store.isIntegrated ? ['mini', 'standard'] : ['mini', 'standard', 'theater', 'full'];

    store.cycleSize(allowed);
};

const handleToggleDock = (): void => {
    if (!isWindowMode.value) {
        return;
    }

    if (!store.isFloating) {
        if (windowRef.value) {
            const rect = windowRef.value.getBoundingClientRect();
            store.updatePosition(rect.left, rect.top);
        }

        store.setDockMode(false, false);
    } else {
        store.setDockMode(false, true);
    }

    emit('toggle-dock');
};

const handleClose = (): void => {
    pause();

    if (isWindowMode.value) {
        store.setOpen(false);
    }

    emit('close');
};

const handleToggleFullscreen = (): void => {
    if (!windowRef.value) {
        return;
    }

    if (!document.fullscreenElement) {
        void windowRef.value.requestFullscreen();
    } else {
        void document.exitFullscreen();
    }
};

// ─── Playback / segment handlers ───────────────────────────────────────

const handleSegmentSelect = (segment: MediaSegment): void => {
    seek(Number(segment.start) || 0);
    setActiveSlug(segment.slug ?? null);
    emit('segment-change', segment);
};

const handleFinalizeAdd = (payload: { start: number; title: string }): void => {
    emit('add-segment', payload);
};

const handleUpdateSegment = (segment: MediaSegment): void => {
    emit('update-segment', segment);
};

const handleDeleteSegment = (segment: MediaSegment): void => {
    emit('delete-segment', segment);
};

// ─── Keyboard ──────────────────────────────────────────────────────────

const handleKeyDown = (event: KeyboardEvent): void => {
    const action = getPlayerShortcut(event, { isOpen: isOpen.value, isCollapsed: isCollapsed.value });

    if (!action) {
        return;
    }

    switch (action) {
        case 'toggle-play':
            event.preventDefault();
            togglePlay();
            break;
        case 'seek-forward':
            event.preventDefault();
            seek(currentTime.value + 10);
            break;
        case 'seek-backward':
            event.preventDefault();
            seek(currentTime.value - 10);
            break;
        case 'toggle-mute':
            toggleMute();
            break;
        case 'toggle-fullscreen':
            handleToggleFullscreen();
            break;
    }
};

onMounted(() => {
    isClient.value = true;

    if (isWindowMode.value) {
        store.setDockMode(false, false);
        store.updateDimensions(store.dimensions.width || 500, props.type === 'audio' ? 240 : 480);
        store.updatePosition(20, 130);
    }

    window.addEventListener('keydown', handleKeyDown);
    attemptAutoplay();
});

onUnmounted(() => {
    window.removeEventListener('keydown', handleKeyDown);

    if (isWindowMode.value) {
        store.cancelDrag();
        store.cancelResize();
    }
});

defineExpose({ seek });

// ─── Layout ────────────────────────────────────────────────────────────

const windowClasses = computed(() => ({
    'maximized fixed inset-0 !top-[48px] z-[999999]': sizeMode.value === 'full',
    'fixed z-[90] rounded-2xl border border-white/5 shadow-[0_20px_50px_rgba(0,0,0,0.5)]':
        isFloating.value && sizeMode.value !== 'full',
    'relative z-50 overflow-visible rounded-2xl border border-white/5 shadow-2xl':
        !isFloating.value && sizeMode.value !== 'full',
    'mode-mini': sizeMode.value === 'mini',
    'mode-theater': sizeMode.value === 'theater',
}));

const windowStyle = computed((): Record<string, string> => {
    if (!isWindowMode.value) {
        return {};
    }

    if (sizeMode.value === 'full') {
        return {
            left: '0px',
            top: '48px',
            width: '100vw',
            height: 'calc(100vh - 48px)',
            transition: 'none',
        };
    }

    const width =
        sizeMode.value === 'mini'
            ? '320px'
            : sizeMode.value === 'theater'
              ? isFloating.value
                  ? '800px'
                  : '100%'
              : `${store.dimensions.width || 500}px`;
    const height = isCollapsed.value
        ? '86px'
        : sizeMode.value === 'mini'
          ? '180px'
          : `${store.dimensions.height || (props.type === 'audio' ? 240 : 480)}px`;

    if (isFloating.value) {
        return {
            left: `${store.windowPos.left}px`,
            top: `${store.windowPos.top}px`,
            width,
            height,
            transition: 'none',
        };
    }

    return { width, height, transition: 'none', overflow: 'visible' };
});

const stageWrapperClass = computed(() => {
    if (isWindowMode.value) {
        return 'relative flex min-h-0 flex-1';
    }

    return props.type === 'video' ? 'relative flex aspect-video max-h-80 w-full' : 'relative flex h-36 w-full';
});

const playlistWrapperClass = computed(() =>
    isWindowMode.value ? 'relative z-[100] h-full w-[180px] shrink-0' : 'max-h-56 w-full border-t border-[#222]',
);
</script>

<template>
    <Teleport to="body" :disabled="!isWindowMode || !isClient">
        <div
            v-show="isOpen && (isClient || !isWindowMode)"
            ref="windowRef"
            dir="ltr"
            class="pot-window-v2"
            :class="
                isWindowMode
                    ? windowClasses
                    : 'relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#141414] text-left shadow-2xl'
            "
            :style="windowStyle"
        >
            <ResizeHandles
                v-if="isWindowMode && isFloating && sizeMode !== 'full' && !isCollapsed"
                @start-resize="store.startResize"
            />

            <div
                class="flex h-full w-full overflow-hidden bg-[#141414] shadow-black drop-shadow-2xl"
                :class="isWindowMode ? '' : 'flex-col'"
            >
                <div class="flex min-w-0 flex-1 flex-col" :class="isWindowMode ? 'border-r border-[#222]' : ''">
                    <PlayerHeader
                        :title="title"
                        :subtitle="subtitle"
                        :is-docked="isWindowMode ? store.isDocked : false"
                        :is-integrated="isWindowMode ? store.isIntegrated : false"
                        :is-collapsed="isCollapsed"
                        :size-mode="sizeMode"
                        :embedded="!isWindowMode"
                        :format-label="formatLabel"
                        :copy-symbol="copySymbol"
                        :recordings="playerRecordings"
                        :active-recording-id="recordingId"
                        @select-recording="handleSelectRecording"
                        @start-drag="startDrag"
                        @toggle-dock="handleToggleDock"
                        @cycle-size="cycleSize"
                        @toggle-collapse="toggleCollapse"
                        @close="handleClose"
                    />

                    <div class="relative flex min-h-0 flex-1 overflow-hidden">
                        <div class="flex min-w-0 flex-1 flex-col">
                            <div :class="stageWrapperClass">
                                <VideoScreen
                                    v-show="!isCollapsed"
                                    ref="videoScreenRef"
                                    :src="src"
                                    :poster="poster"
                                    :type="type"
                                    :is-playing="isPlaying"
                                    :title="title"
                                    :current-time="currentTime"
                                    :duration="displayDuration"
                                    :format-label="formatLabel"
                                    :channels-label="channelsLabel"
                                    :sample-rate-label="sampleRateLabel"
                                    @click="togglePlay"
                                />
                                <div
                                    v-if="!src && !isCollapsed"
                                    role="status"
                                    aria-live="polite"
                                    class="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/70 px-4 text-center text-sm font-bold text-amber-200"
                                >
                                    الوسائط غير متاحة
                                </div>
                            </div>

                            <PlayerControls
                                :is-playing="isPlaying"
                                :current-time="currentTime"
                                :duration="displayDuration"
                                :volume="volume"
                                :playback-rate="playbackRate"
                                :loop-range="loopRange"
                                :segments="segments"
                                :active-segment-slug="activeSlug"
                                :is-playlist-open="isPlaylistOpen"
                                :is-open="isOpen"
                                :is-collapsed="isCollapsed"
                                :show-playlist="canManageSegments || segments.length > 0"
                                @toggle-play="togglePlay"
                                @seek="seek"
                                @update:volume="setVolume"
                                @set-playback-rate="setPlaybackRate"
                                @toggle-loop="toggleLoopPoint"
                                @toggle-playlist="togglePlaylist"
                                @toggle-fullscreen="handleToggleFullscreen"
                                @add-segment="pause"
                                @segment-change="handleSegmentSelect"
                            />
                        </div>

                        <div v-if="isPlaylistOpen" :class="playlistWrapperClass">
                            <PlayerPlaylist
                                :title="title"
                                :segments="segments"
                                :active-slug="activeSlug"
                                :current-time="currentTime"
                                :duration="displayDuration"
                                :can-manage-segments="canManageSegments"
                                @close="togglePlaylist"
                                @select="handleSegmentSelect"
                                @add="pause"
                                @commit-add="handleFinalizeAdd"
                                @delete="handleDeleteSegment"
                                @update="handleUpdateSegment"
                                @navigate-full="emit('navigate-full')"
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </Teleport>
</template>
