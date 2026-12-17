<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch, type ComponentPublicInstance } from 'vue';

import {
    isTimeInSegment,
    resolveSegmentBounds,
    segmentProgressPercent,
    type ReaderSegment,
} from '../../composables/mediaSyncBounds';
import { useReaderStore, type ReaderHierarchyNode } from '../../composables/readerStore';
import { useTheme } from '../../composables/readerTheme';

const props = defineProps<{
    currentTime: number;
    hierarchy: ReaderHierarchyNode[];
    activeSlug: string | null;
}>();

const emit = defineEmits<{ seek: [time: number]; scroll: [event: Event] }>();

const store = useReaderStore();
const { currentThemeClasses: themeClasses } = useTheme();

const syncRoot = ref<HTMLElement | null>(null);
const segmentRefs = ref<Array<HTMLElement | null>>([]);

const applyImageAltFallback = (): void => {
    syncRoot.value?.querySelectorAll('img:not([alt])').forEach((image) => {
        image.setAttribute('alt', '');
    });
};

onMounted(() => nextTick(applyImageAltFallback));
watch(
    () => props.hierarchy,
    () => nextTick(applyImageAltFallback),
    { deep: true },
);

const segments = computed<ReaderSegment[]>(() => resolveSegmentBounds(props.hierarchy));

// The segment that currently contains the playback time.
const activeSegmentIndex = computed(() => segments.value.findIndex((node) => isTimeInSegment(props.currentTime, node)));

const setSegmentRef = (element: Element | ComponentPublicInstance | null, index: number): void => {
    segmentRefs.value[index] = element instanceof HTMLElement ? element : null;
};

// Keep the playing segment in view during playback.
watch(activeSegmentIndex, (newIndex) => {
    if (newIndex !== -1) {
        segmentRefs.value[newIndex]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
});

// Follow manual navigation from the TOC.
watch(
    () => props.activeSlug,
    (newSlug) => {
        if (!newSlug) {
            return;
        }

        const index = segments.value.findIndex((node) => node.slug === newSlug);

        if (index !== -1) {
            segmentRefs.value[index]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    },
    { immediate: true },
);

const formatTime = (seconds: number | null): string => {
    if (!seconds) {
        return '00:00';
    }

    const minutes = Math.floor(seconds / 60);
    const rest = Math.floor(seconds % 60);

    return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
};

const handleSegmentClick = (node: ReaderSegment): void => {
    if (node.slug !== props.activeSlug) {
        store.navigate(node.slug);
    }

    emit('seek', node.start_time);
};
</script>

<template>
    <div class="flex h-full flex-col overflow-hidden">
        <div
            id="media-sync-viewport"
            ref="syncRoot"
            class="flex-1 space-y-6 overflow-y-auto p-6"
            @scroll="$emit('scroll', $event)"
        >
            <div
                v-for="(node, index) in segments"
                :key="node.id"
                :ref="(element) => setSegmentRef(element, index)"
                :class="[
                    'group relative cursor-pointer rounded-3xl border-2 p-6 transition-all duration-500',
                    activeSegmentIndex === index
                        ? 'border-blue-500/30 bg-blue-500/10 shadow-xl shadow-blue-500/5'
                        : 'border-transparent bg-black/5 hover:border-black/10 dark:bg-white/5 dark:hover:border-white/10',
                ]"
                @click="handleSegmentClick(node)"
            >
                <div
                    v-if="activeSegmentIndex === index"
                    class="absolute top-6 -right-1 h-10 w-2 rounded-full bg-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.5)]"
                />

                <div class="mb-4 flex items-start justify-between">
                    <span
                        :class="[
                            'text-xs font-black tracking-tighter uppercase',
                            activeSegmentIndex === index ? 'text-blue-500' : 'text-slate-400',
                        ]"
                    >
                        مقطع {{ index + 1 }}
                    </span>
                    <span class="font-mono text-xs font-bold opacity-40 transition-opacity group-hover:opacity-100">
                        {{ formatTime(node.start_time) }} -
                        {{ node.end_time === null ? '—' : formatTime(node.end_time) }}
                    </span>
                </div>

                <h3 class="mb-4 text-lg leading-relaxed font-bold">{{ node.title }}</h3>

                <div
                    v-if="activeSegmentIndex === index && segmentProgressPercent(currentTime, node) !== null"
                    class="mt-6 h-1 w-full overflow-hidden rounded-full bg-blue-500/10"
                >
                    <div
                        class="h-full bg-blue-500 transition-all duration-300"
                        :style="{ width: `${segmentProgressPercent(currentTime, node)}%` }"
                    />
                </div>
            </div>

            <div
                v-if="segments.length === 0"
                :class="['flex flex-col items-center justify-center py-20 opacity-20', themeClasses.text]"
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="mb-4 h-16 w-16"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2z"
                    />
                </svg>
                <p class="text-sm font-bold italic">لا توجد مقاطع بعد</p>
            </div>
        </div>
    </div>
</template>
