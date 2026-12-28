<script setup lang="ts">
import { useManuscriptStore } from '../../composables/manuscriptStore';

const store = useManuscriptStore();

const pageUrl = (index: number): string => store.getPageUrl(index, store.displayedVersions[0]);
</script>

<template>
    <div class="h-full w-full overflow-auto">
        <div class="flex flex-col items-center gap-6 px-4 py-8 pb-20 pt-28 md:px-0 md:pt-20">
            <div
                v-for="i in store.totalPages"
                :id="`shot-${i}`"
                :key="i"
                class="group relative w-full bg-black shadow-2xl"
                :style="{ width: `calc(min(100%, 48rem) * ${store.zoomLevel})` }"
            >
                <img
                    v-if="pageUrl(i)"
                    :src="pageUrl(i)"
                    :alt="`لقطة ${i}`"
                    loading="lazy"
                    class="h-auto w-full object-contain opacity-90 transition-opacity group-hover:opacity-100"
                />
                <div
                    v-else
                    class="flex aspect-[2/3] w-full items-center justify-center font-mono text-sm text-white/30"
                >
                    لقطة {{ i }}
                </div>

                <!-- Minimal overlay -->
                <div
                    class="absolute bottom-4 right-4 rounded bg-black/40 px-2 py-1 font-mono text-xs text-white/60 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100"
                >
                    #{{ i }}
                </div>
            </div>
        </div>
    </div>
</template>
