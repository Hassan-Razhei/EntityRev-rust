<script setup lang="ts">
import { onUnmounted, ref } from 'vue';

import { useManuscriptStore, type ManuscriptVersionEntry } from '../../composables/manuscriptStore';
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

const versionPageCount = (version: ManuscriptVersionEntry): number => version.pages.length;

const goToPreviousPage = (version: ManuscriptVersionEntry): void => {
    const maxPages = versionPageCount(version);

    if (maxPages === 0) return;

    const current = store.getVersionShot(version.id);

    if (current > maxPages) {
        store.setVersionShot(version.id, maxPages);
        return;
    }

    if (current > 1) {
        store.setVersionShot(version.id, current - 1);
    }
};

const goToNextPage = (version: ManuscriptVersionEntry): void => {
    const maxPages = versionPageCount(version);

    if (maxPages === 0) return;

    const current = store.getVersionShot(version.id);

    if (current < maxPages) {
        store.setVersionShot(version.id, current + 1);
    }
};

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
                class="relative flex h-full flex-col items-center overflow-hidden border-white/5 bg-black/40 pb-12"
                :class="{ 'border-l': index > 0 }"
                :style="{ width: `${panelWidth(index)}%` }"
            >
                <!-- Version badge -->
                <div
                    class="pointer-events-none absolute top-14 right-4 z-10 flex items-center gap-2 rounded-lg border border-white/10 bg-black/70 px-3 py-1 text-white shadow-md backdrop-blur-md"
                >
                    <span class="h-2 w-2 rounded-full bg-blue-500" />
                    <span class="text-xs font-bold">{{ version.name }}</span>
                    <span class="font-mono text-[10px] text-white/50">لوحة {{ store.getVersionShot(version.id) }}</span>
                </div>

                <!-- Filename overlay -->
                <div
                    class="pointer-events-none absolute top-14 left-4 z-10 rounded bg-black/40 px-2 py-1 font-mono text-[10px] text-white/50 backdrop-blur"
                >
                    {{ parseFilename(pageUrl(version.id)) }}
                </div>

                <!-- Image -->
                <div class="flex min-h-0 w-full flex-1 items-center justify-center p-4 pt-14">
                    <img
                        v-if="pageUrl(version.id)"
                        :src="pageUrl(version.id)"
                        :alt="version.name"
                        class="max-h-full max-w-full object-contain opacity-90 shadow-2xl transition-opacity hover:opacity-100"
                    />
                    <span v-else class="font-mono text-sm text-white/30">لا توجد صورة</span>
                </div>

                <!-- Per-copy page filmstrip -->
                <div class="panel-filmstrip relative z-20 flex w-full shrink-0 items-center gap-2 px-3 pb-1">
                    <button
                        type="button"
                        class="panel-prev-button shrink-0 rounded border border-white/10 bg-white/5 px-2 py-1 text-[9px] font-bold text-stone-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                        :disabled="versionPageCount(version) === 0 || store.getVersionShot(version.id) <= 1"
                        :aria-label="`اللقطة السابقة - ${version.name}`"
                        title="السابق"
                        @click="goToPreviousPage(version)"
                    >
                        السابق
                    </button>
                    <span class="panel-shot-number shrink-0 font-mono text-[10px] font-bold text-stone-300">
                        #{{ store.getVersionShot(version.id) }}
                    </span>
                    <div class="panel-pages-viewport custom-scrollbar min-w-0 flex-1 overflow-x-auto">
                        <div class="panel-pages flex shrink-0 items-center gap-1">
                            <button
                                v-for="page in versionPageCount(version)"
                                :key="page"
                                type="button"
                                class="panel-filmstrip-button h-6 w-5 shrink-0 rounded-sm border border-white/10 text-[9px] font-bold transition-all"
                                :class="
                                    page === store.getVersionShot(version.id)
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white/5 text-stone-400 hover:bg-white/10 hover:text-stone-200'
                                "
                                :title="`لقطة ${page}`"
                                :aria-label="`لقطة ${page} - ${version.name}`"
                                @click="store.setVersionShot(version.id, page)"
                            >
                                {{ page }}
                            </button>
                        </div>
                    </div>
                    <button
                        type="button"
                        class="panel-next-button shrink-0 rounded border border-white/10 bg-white/5 px-2 py-1 text-[9px] font-bold text-stone-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                        :disabled="
                            versionPageCount(version) === 0 ||
                            store.getVersionShot(version.id) >= versionPageCount(version)
                        "
                        :aria-label="`اللقطة التالية - ${version.name}`"
                        title="التالي"
                        @click="goToNextPage(version)"
                    >
                        التالي
                    </button>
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

<style scoped>
.custom-scrollbar {
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
}

.custom-scrollbar::-webkit-scrollbar {
    height: 4px;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
    border-radius: 9999px;
    background: rgba(255, 255, 255, 0.2);
}
</style>
