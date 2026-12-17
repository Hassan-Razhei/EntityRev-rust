<script setup lang="ts">
// ─── Video/audio stage ────────────────────────────────────────────────────
// The media surface itself plus the time/title overlay. Audio elements stay
// hidden; the overlay carries the information instead.

import { ref } from 'vue';

import { formatMediaTime } from '../../composables/useMedia';
import PlayerIcon from './PlayerIcon.vue';

const props = withDefaults(
    defineProps<{
        src?: string | null;
        poster?: string | null;
        type?: 'audio' | 'video';
        isPlaying?: boolean;
        title?: string;
        currentTime?: number;
        duration?: number;
        captionsSrc?: string;
        formatLabel?: string | null;
        channelsLabel?: string | null;
        sampleRateLabel?: string | null;
    }>(),
    {
        src: null,
        poster: null,
        type: 'video',
        isPlaying: false,
        title: '',
        currentTime: 0,
        duration: 0,
        captionsSrc: '',
        formatLabel: null,
        channelsLabel: null,
        sampleRateLabel: null,
    },
);

defineEmits<{ click: [] }>();

const mediaRef = ref<HTMLMediaElement | null>(null);

defineExpose({ mediaRef });

const metaLabels = (): string[] =>
    [props.formatLabel, props.channelsLabel, props.sampleRateLabel].filter(
        (label): label is string => typeof label === 'string' && label.length > 0,
    );
</script>

<template>
    <div
        class="stage relative flex min-h-0 flex-1 cursor-pointer items-center justify-center overflow-hidden bg-black"
        role="button"
        tabindex="0"
        :aria-label="isPlaying ? 'إيقاف مؤقت' : 'تشغيل'"
        @click="$emit('click')"
        @keydown.enter.prevent="$emit('click')"
        @keydown.space.prevent="$emit('click')"
    >
        <video
            v-if="type === 'video'"
            ref="mediaRef"
            :src="src ?? undefined"
            :poster="poster ?? undefined"
            preload="metadata"
            :aria-label="title || 'مشغّل الفيديو'"
            class="absolute inset-0 z-[1] h-full w-full object-contain"
        >
            <track v-if="captionsSrc" kind="captions" :src="captionsSrc" default />
        </video>

        <audio
            v-else
            ref="mediaRef"
            :src="src ?? undefined"
            preload="metadata"
            :aria-label="title || 'مشغّل الصوت'"
            class="hidden"
        ></audio>

        <div
            v-if="type === 'audio' && poster"
            class="album-art absolute top-0 left-0 z-0 h-[60%] w-full bg-cover bg-center opacity-60"
            :style="{
                backgroundImage: `url(${poster})`,
                maskImage: 'linear-gradient(to bottom, black 50%, transparent 100%)',
                WebkitMaskImage: 'linear-gradient(to bottom, black 50%, transparent 100%)',
            }"
        ></div>

        <div class="info-overlay pointer-events-none absolute bottom-5 left-5 z-10 w-[calc(100%-40px)]" dir="ltr">
            <div class="flex items-end">
                <div class="big-time mb-1 text-5xl leading-none font-bold text-white drop-shadow-md">
                    {{ formatMediaTime(currentTime) }}
                </div>
                <div class="total-time-small ml-2 pb-2 text-xl text-gray-400 opacity-60">
                    / {{ formatMediaTime(duration) }}
                </div>
            </div>
            <div class="track-details mt-2 flex items-center gap-2 text-[13px] text-yellow-500 drop-shadow-md">
                <PlayerIcon name="music" class="h-3 w-3" />
                <span class="font-bold text-white">{{ title }}</span>
            </div>
            <div
                v-if="metaLabels().length"
                class="meta mt-1 flex items-center gap-3 font-mono text-[10px] text-gray-500"
            >
                <span v-for="label in metaLabels()" :key="label">{{ label }}</span>
            </div>
        </div>
    </div>
</template>
