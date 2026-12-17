<script setup lang="ts">
// ─── Player controls ────────────────────────────────────────────────────
// Timeline with segment markers, time display, volume, playback, speed,
// loop, playlist and fullscreen controls.

import { computed, onMounted, onUnmounted, ref } from 'vue';

import type { MediaSegment } from '../../composables/mediaStore';
import { getPlayerVolumeShortcut } from '../../composables/playerShortcuts';
import { formatMediaTime, type LoopRange } from '../../composables/useMedia';
import PlayerIcon from './PlayerIcon.vue';

const props = withDefaults(
    defineProps<{
        isPlaying?: boolean;
        currentTime?: number;
        duration?: number;
        volume?: number;
        playbackRate?: number;
        loopRange?: LoopRange;
        isPlaylistOpen?: boolean;
        segments?: MediaSegment[];
        activeSegmentSlug?: string | null;
        isOpen?: boolean;
        isCollapsed?: boolean;
        showPlaylist?: boolean;
    }>(),
    {
        isPlaying: false,
        currentTime: 0,
        duration: 0,
        volume: 1,
        playbackRate: 1,
        loopRange: () => ({ start: null, end: null, active: false }),
        isPlaylistOpen: false,
        segments: () => [],
        activeSegmentSlug: null,
        isOpen: false,
        isCollapsed: false,
        showPlaylist: true,
    },
);

const emit = defineEmits<{
    'toggle-play': [];
    seek: [time: number];
    'update:volume': [volume: number];
    'toggle-playlist': [];
    'toggle-fullscreen': [];
    'set-playback-rate': [rate: number];
    'toggle-loop': [];
    'add-segment': [segment: { slug: string; start: number; end: number; label: string }];
    'delete-segment': [slug: string];
    'segment-change': [segment: MediaSegment];
}>();

const progressPercent = computed(() => {
    if (!props.duration) {
        return 0;
    }

    return (props.currentTime / props.duration) * 100;
});

const showSpeedMenu = ref(false);
const timelineRef = ref<HTMLElement | null>(null);

const handleTimelineClick = (event: MouseEvent): void => {
    if (!timelineRef.value || !props.duration) {
        return;
    }

    const rect = timelineRef.value.getBoundingClientRect();
    const position = (event.clientX - rect.left) / rect.width;

    emit('seek', position * props.duration);
};

const isDraggingVolume = ref(false);
let removeVolumeDragListeners: (() => void) | null = null;

const updateVolumeFromEvent = (event: MouseEvent, slider: Element): void => {
    const rect = slider.getBoundingClientRect();
    const next = (event.clientX - rect.left) / rect.width;

    emit('update:volume', Math.max(0, Math.min(next, 1)));
};

const handleVolumeClick = (event: MouseEvent): void => {
    const slider = (event.target as HTMLElement).closest('.vol-slider');

    if (slider) {
        updateVolumeFromEvent(event, slider);
    }
};

const startVolumeDrag = (event: MouseEvent): void => {
    // Drop listeners left over from a previous drag before registering new ones.
    removeVolumeDragListeners?.();

    isDraggingVolume.value = true;
    const slider = (event.target as HTMLElement).closest('.vol-slider');

    if (!slider) {
        return;
    }

    const onMouseMove = (moveEvent: MouseEvent): void => {
        updateVolumeFromEvent(moveEvent, slider);
    };

    const onMouseUp = (): void => {
        removeVolumeDragListeners?.();
    };

    removeVolumeDragListeners = () => {
        isDraggingVolume.value = false;
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        removeVolumeDragListeners = null;
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    updateVolumeFromEvent(event, slider);
};

const isVolumeLocked = ref(false);
const volumeRef = ref<HTMLElement | null>(null);
const lastVolume = ref(1);

const toggleVolumeLock = (event: MouseEvent): void => {
    event.stopPropagation();
    isVolumeLocked.value = !isVolumeLocked.value;
};

const toggleMute = (): void => {
    if (props.volume > 0) {
        lastVolume.value = props.volume;
        emit('update:volume', 0);
    } else {
        emit('update:volume', lastVolume.value || 0.5);
    }
};

const handleClickOutside = (event: MouseEvent): void => {
    if (isVolumeLocked.value && volumeRef.value && !volumeRef.value.contains(event.target as Node)) {
        isVolumeLocked.value = false;
    }
};

const addQuickSegment = (): void => {
    emit('add-segment', {
        slug: `seg-${Date.now()}`,
        start: props.currentTime,
        end: props.duration,
        label: `Segment at ${formatMediaTime(props.currentTime)}`,
    });
};

const handleVolumeWheel = (event: WheelEvent): void => {
    const step = 0.05;
    const next = event.deltaY < 0 ? props.volume + step : props.volume - step;

    emit('update:volume', Math.max(0, Math.min(next, 1)));
};

const handleKeydown = (event: KeyboardEvent): void => {
    const action = getPlayerVolumeShortcut(event, {
        isOpen: props.isOpen,
        isCollapsed: props.isCollapsed,
    });

    if (!action) {
        return;
    }

    event.preventDefault();
    const step = 0.05;
    const direction = action === 'volume-up' ? 1 : -1;
    const next = props.volume + step * direction;

    emit('update:volume', Math.max(0, Math.min(next, 1)));
};

onMounted(() => {
    window.addEventListener('keydown', handleKeydown);
    window.addEventListener('mousedown', handleClickOutside);
});

onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown);
    window.removeEventListener('mousedown', handleClickOutside);
    removeVolumeDragListeners?.();
});
</script>

<template>
    <div class="footer flex h-14 flex-col bg-transparent" dir="ltr">
        <!-- Timeline -->
        <div
            ref="timelineRef"
            class="timeline group relative flex h-5 w-full cursor-pointer items-center px-0 transition-all duration-300"
            @click="handleTimelineClick"
        >
            <div
                class="seek-bg absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/10 transition-all group-hover:h-2 group-hover:bg-white/15"
            ></div>

            <div
                v-for="segment in segments"
                :key="String(segment.slug ?? segment.id ?? segment.title)"
                class="pointer-events-none absolute top-1/2 z-10 h-1.5 w-[2px] -translate-y-1/2 bg-white/40 transition-all group-hover:h-3 group-hover:bg-yellow-500/80"
                :style="{ left: `${duration > 0 ? (Number(segment.start ?? 0) / duration) * 100 : 0}%` }"
                :title="segment.label ?? segment.title"
            ></div>

            <div
                class="progress group-hover:h-2 relative top-0 h-1.5 rounded-full transition-all duration-300"
                :style="{
                    width: `${progressPercent}%`,
                    background: 'linear-gradient(90deg, #ca8a04 0%, #eab308 100%)',
                    boxShadow: '0 0 15px rgba(234, 179, 8, 0.4)',
                }"
            >
                <div
                    class="thumb absolute top-1/2 -right-1.5 h-3 w-3 -translate-y-1/2 scale-50 rounded-full border-2 border-yellow-600 bg-white opacity-0 shadow-[0_0_10px_rgba(255,255,255,0.5)] transition-all duration-300 group-hover:scale-100 group-hover:opacity-100"
                ></div>
            </div>
        </div>

        <!-- Controls row -->
        <div class="grid h-9 grid-cols-3 items-center px-3 text-[#888]">
            <!-- Left: time & volume -->
            <div class="flex items-center justify-start gap-4">
                <div class="font-mono text-[10px] text-gray-400">
                    {{ formatMediaTime(currentTime) }} / {{ formatMediaTime(duration) }}
                </div>

                <div class="ml-2 flex items-center gap-0.5">
                    <button
                        type="button"
                        class="p-0.5 text-gray-500 transition-colors hover:text-white"
                        :title="volume === 0 ? 'Unmute' : 'Mute'"
                        :aria-label="volume === 0 ? 'إلغاء كتم الصوت' : 'كتم الصوت'"
                        :aria-pressed="volume === 0"
                        @click="toggleMute"
                    >
                        <PlayerIcon :name="volume === 0 ? 'volume-off' : 'volume-on'" class="h-3 w-3" />
                    </button>

                    <div
                        ref="volumeRef"
                        class="group/vol relative flex h-full w-5 items-center justify-center"
                        @wheel.prevent="handleVolumeWheel"
                    >
                        <button
                            type="button"
                            class="z-10 transition-opacity duration-300"
                            :class="{
                                'opacity-25': isVolumeLocked,
                                'group-hover/vol:opacity-25': !isVolumeLocked,
                            }"
                            aria-label="تثبيت مستوى الصوت"
                            :aria-expanded="isVolumeLocked"
                            @click="toggleVolumeLock"
                        >
                            <PlayerIcon
                                :name="volume === 0 ? 'volume-off' : 'volume-on'"
                                class="h-3 w-3 text-gray-500 group-hover/vol:text-white"
                                :class="{ 'text-white': isVolumeLocked }"
                            />
                        </button>

                        <div
                            class="absolute top-1/2 left-1/2 z-20 flex h-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-2 overflow-hidden rounded-full border border-[#333] bg-[#141414] shadow-2xl transition-all duration-300 ease-out"
                            :class="[
                                isVolumeLocked || isDraggingVolume
                                    ? 'w-24 opacity-100'
                                    : 'w-0 opacity-0 group-hover/vol:w-24 group-hover/vol:opacity-100',
                                { 'pointer-events-none': !isVolumeLocked && !isDraggingVolume },
                            ]"
                        >
                            <div
                                class="vol-slider group/slider relative h-1 w-12 cursor-pointer rounded-full bg-[#333]"
                                @mousedown.prevent="startVolumeDrag"
                                @click="handleVolumeClick"
                            >
                                <div class="absolute -inset-x-0 -inset-y-2 z-0"></div>
                                <div
                                    class="vol-fill relative z-10 h-full rounded-full bg-[#eab308]"
                                    :style="{ width: `${volume * 100}%` }"
                                ></div>
                            </div>

                            <span class="min-w-[20px] text-right font-mono text-[9px] text-gray-300 select-none">
                                {{ Math.round(volume * 100) }}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Center: playback -->
            <div class="flex items-center justify-center gap-3">
                <button
                    type="button"
                    class="transition-transform hover:text-white active:scale-90"
                    title="Previous 10s"
                    aria-label="الرجوع 10 ثوانٍ"
                    @click="$emit('seek', currentTime - 10)"
                >
                    <PlayerIcon name="skip-back" class="h-2.5 w-2.5" />
                </button>
                <button
                    type="button"
                    class="p-1 transition-transform hover:text-white active:scale-95"
                    :title="isPlaying ? 'Pause' : 'Play'"
                    :aria-label="isPlaying ? 'إيقاف مؤقت' : 'تشغيل'"
                    @click="$emit('toggle-play')"
                >
                    <PlayerIcon :name="isPlaying ? 'pause' : 'play'" class="h-3 w-3 text-gray-200" />
                </button>
                <button
                    type="button"
                    class="transition-transform hover:text-white active:scale-90"
                    title="Next 10s"
                    aria-label="التقدم 10 ثوانٍ"
                    @click="$emit('seek', currentTime + 10)"
                >
                    <PlayerIcon name="skip-forward" class="h-2.5 w-2.5" />
                </button>
            </div>

            <!-- Right: utilities -->
            <div class="relative flex items-center justify-end gap-2">
                <button
                    type="button"
                    class="w-auto px-1 text-[9px] font-bold text-gray-500 transition-colors hover:text-white"
                    aria-label="سرعة التشغيل"
                    aria-haspopup="menu"
                    :aria-expanded="showSpeedMenu"
                    @click="showSpeedMenu = !showSpeedMenu"
                >
                    {{ playbackRate }}x
                </button>

                <div
                    v-if="showSpeedMenu"
                    class="absolute right-8 bottom-full z-50 mb-2 flex min-w-[70px] origin-bottom-right flex-col rounded border border-[#333] bg-[#1a1a1a] py-1 shadow-xl"
                >
                    <div class="border-b border-[#333] px-2 py-1 text-[10px] font-bold text-gray-500">Speed</div>
                    <button
                        v-for="rate in [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0]"
                        :key="rate"
                        type="button"
                        class="flex items-center justify-between px-2 py-1.5 text-left text-xs transition-colors hover:bg-[#333]"
                        :class="rate === playbackRate ? 'font-bold text-yellow-500' : 'text-gray-300'"
                        @click="
                            $emit('set-playback-rate', rate);
                            showSpeedMenu = false;
                        "
                    >
                        {{ rate === 1.0 ? 'Normal' : `${rate}x` }}
                        <span v-if="rate === playbackRate" class="h-1.5 w-1.5 rounded-full bg-yellow-500"></span>
                    </button>
                </div>

                <button
                    type="button"
                    class="transition-transform hover:text-white active:scale-95"
                    title="Repeat"
                    aria-label="تكرار مقطع"
                    :aria-pressed="loopRange.start !== null"
                    @click="$emit('toggle-loop')"
                >
                    <PlayerIcon
                        name="repeat"
                        class="h-2.5 w-2.5"
                        :class="{ 'text-yellow-500': loopRange.start !== null }"
                    />
                </button>

                <button
                    v-if="showPlaylist"
                    type="button"
                    class="flex items-center gap-1 transition-all hover:text-white active:scale-95"
                    :title="isPlaylistOpen ? 'Hide Chapters' : 'Show Chapters'"
                    :aria-label="isPlaylistOpen ? 'إخفاء الفصول' : 'إظهار الفصول'"
                    :aria-pressed="isPlaylistOpen"
                    @click="$emit('toggle-playlist')"
                >
                    <PlayerIcon
                        :name="isPlaylistOpen ? 'panel-close' : 'panel-open'"
                        class="h-2.5 w-2.5"
                        :class="{ 'text-white': isPlaylistOpen }"
                    />
                </button>

                <button
                    type="button"
                    class="transition-transform hover:text-white active:scale-95"
                    title="Fullscreen"
                    aria-label="ملء الشاشة"
                    @click="$emit('toggle-fullscreen')"
                >
                    <PlayerIcon name="maximize" class="h-2.5 w-2.5" />
                </button>
            </div>
        </div>
    </div>
</template>
