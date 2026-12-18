<script setup lang="ts">
import { useManuscriptStore } from '../../composables/manuscriptStore';

const store = useManuscriptStore();

const pageUrl = (index: number): string => store.getPageUrl(index, store.displayedVersions[0]);

const handleDoubleClick = (index: number): void => {
    store.setShot(index);
    store.viewMode = 'list';
};
</script>

<template>
    <div class="h-full w-full overflow-y-auto px-4">
        <div class="grid grid-cols-4 gap-2 pb-20 pt-20 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10">
            <div
                v-for="i in store.totalPages"
                :key="i"
                class="group relative aspect-[2/3] cursor-pointer overflow-hidden rounded border border-white/5 bg-white/5 transition-colors hover:border-blue-500/50"
                @click="store.setShot(i)"
                @dblclick="handleDoubleClick(i)"
            >
                <img
                    v-if="pageUrl(i)"
                    :src="pageUrl(i)"
                    :alt="`لقطة ${i}`"
                    loading="lazy"
                    class="h-full w-full object-cover opacity-70 transition-opacity group-hover:opacity-100"
                />
                <span v-else class="flex h-full w-full items-center justify-center font-mono text-xs text-white/30">
                    {{ i }}
                </span>

                <!-- Compact number overlay -->
                <div
                    class="pointer-events-none absolute inset-0 flex items-end justify-start bg-gradient-to-t from-black/80 to-transparent p-1 opacity-0 transition-opacity group-hover:opacity-100"
                >
                    <span class="font-mono text-[10px] font-bold text-white">#{{ i }}</span>
                </div>

                <!-- Active indicator -->
                <div
                    v-if="i === store.shotNumber"
                    class="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-blue-500 shadow-sm shadow-blue-500/50"
                />
            </div>
        </div>
    </div>
</template>
