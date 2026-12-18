<script setup lang="ts">
import { onUnmounted, ref } from 'vue';

import { useManuscriptStore } from '../../composables/manuscriptStore';
import { calculateResize, parseFilename } from '../../composables/useManuscript';

const store = useManuscriptStore();
const isResizing = ref(false);
const resizeIndex = ref(-1);

const pageUrl = (versionId: string): string => {
    const version = store.allVersions.find((entry) => entry.id === versionId) ?? null;

    return store.getPageUrl(store.getVersionShot(versionId), version);
};

const panelWidth = (index: number): number =>
    store.panelWidths[index] ?? 100 / Math.max(1, store.displayedVersions.length);

const handleResizeMove = (event: MouseEvent): void => {
    if (!isResizing.value) {
        return;
    }

    const container = document.getElementById('compare-container');

    if (!container) {
        return;
    }

    const index = resizeIndex.value;
    const nextIndex = index + 1;

    if (nextIndex >= store.panelWidths.length) {
        return;
    }

    const result = calculateResize(
        event.movementX,
        container.getBoundingClientRect().width,
        store.panelWidths[index],
        store.panelWidths[nextIndex],
    );

    if (result) {
        store.panelWidths[index] = result.newCurrent;
        store.panelWidths[nextIndex] = result.newNext;
    }
};

const stopResizing = (): void => {
    isResizing.value = false;
    resizeIndex.value = -1;
    window.removeEventListener('mousemove', handleResizeMove);
    window.removeEventListener('mouseup', stopResizing);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
};

const startResizing = (event: MouseEvent, index: number): void => {
    isResizing.value = true;
    resizeIndex.value = index;
    window.addEventListener('mousemove', handleResizeMove);
    window.addEventListener('mouseup', stopResizing);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
};

onUnmounted(stopResizing);
</script>

<template>
    <div id="compare-container" class="flex h-full w-full overflow-hidden">
        <template v-for="(version, index) in store.displayedVersions" :key="version.id">
            <div
                class="relative flex flex-col items-center justify-center overflow-hidden border-white/5 bg-black/40"
                :class="{ 'border-l': index > 0 }"
                :style="{ width: `${panelWidth(index)}%` }"
            >
                <!-- Version badge -->
                <div
                    class="pointer-events-none absolute right-4 top-14 z-10 flex items-center gap-2 rounded-lg border border-white/10 bg-black/70 px-3 py-1 text-white shadow-md backdrop-blur-md"
                >
                    <span class="h-2 w-2 rounded-full bg-blue-500" />
                    <span class="text-xs font-bold">{{ version.name }}</span>
                    <span class="font-mono text-[10px] text-white/50">لوحة {{ store.getVersionShot(version.id) }}</span>
                </div>

                <!-- Image -->
                <div class="flex h-full w-full items-center justify-center p-4">
                    <img
                        v-if="pageUrl(version.id)"
                        :src="pageUrl(version.id)"
                        :alt="version.name"
                        class="max-h-full max-w-full object-contain opacity-90 shadow-2xl transition-opacity hover:opacity-100"
                    />
                    <span v-else class="font-mono text-sm text-white/30">لا توجد صورة</span>
                </div>

                <!-- Filename -->
                <div
                    class="pointer-events-none absolute bottom-4 right-4 rounded bg-black/40 px-2 py-1 font-mono text-[10px] text-white/50 backdrop-blur"
                >
                    {{ parseFilename(pageUrl(version.id)) }}
                </div>
            </div>

            <!-- Resize handle -->
            <div
                v-if="index < store.displayedVersions.length - 1"
                class="group/handle relative -ml-2 -mr-2 z-50 flex h-full w-4 cursor-col-resize select-none items-center justify-center"
                @mousedown.prevent="startResizing($event, index)"
            >
                <div class="h-full w-px bg-white/10 transition-colors group-hover/handle:bg-blue-500/50" />
                <div
                    class="absolute flex h-8 w-4 flex-col items-center justify-center gap-0.5 rounded-full border border-white/20 bg-black/60 opacity-0 backdrop-blur transition-opacity hover:border-blue-500/50 hover:bg-black/80 group-hover/handle:opacity-100"
                >
                    <div class="h-0.5 w-0.5 rounded-full bg-white/70" />
                    <div class="h-0.5 w-0.5 rounded-full bg-white/70" />
                    <div class="h-0.5 w-0.5 rounded-full bg-white/70" />
                </div>
            </div>
        </template>
    </div>
</template>
