<script setup lang="ts">
import { parseFilename } from '../../composables/useManuscript';
import { useManuscriptStore } from '../../composables/manuscriptStore';

const store = useManuscriptStore();

const pageUrl = (index: number): string => store.getPageUrl(index, store.displayedVersions[0]);

const pageTitle = (index: number): string => store.displayedVersions[0]?.pages[index - 1]?.title || `لقطة ${index}`;

const handleDoubleClick = (index: number): void => {
    store.setShot(index);
    store.viewMode = 'list';
};
</script>

<template>
    <div class="h-full w-full overflow-y-auto">
        <div class="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-8 pb-20 pt-20">
            <div
                v-for="i in store.totalPages"
                :key="i"
                class="group flex h-20 w-full cursor-pointer items-center gap-4 rounded-lg border border-white/5 bg-white/5 p-2 transition-colors hover:border-white/10 hover:bg-white/10"
                @click="store.setShot(i)"
                @dblclick="handleDoubleClick(i)"
            >
                <!-- Thumbnail -->
                <div class="relative aspect-[2/3] h-full overflow-hidden rounded bg-black shadow-sm">
                    <img
                        v-if="pageUrl(i)"
                        :src="pageUrl(i)"
                        :alt="pageTitle(i)"
                        loading="lazy"
                        class="h-full w-full object-cover opacity-80 transition-opacity group-hover:opacity-100"
                    />
                    <span v-else class="flex h-full w-full items-center justify-center font-mono text-xs text-white/30">
                        {{ i }}
                    </span>
                </div>

                <!-- Metadata -->
                <div class="flex flex-1 flex-col gap-1">
                    <div class="flex items-center gap-2">
                        <span class="font-mono text-sm font-bold text-emerald-400">#{{ i }}</span>
                        <span class="text-xs text-white/60">{{ pageTitle(i) }}</span>
                    </div>
                    <span class="truncate text-xs text-white/40" dir="ltr">{{ parseFilename(pageUrl(i)) }}</span>
                </div>

                <!-- Hover action -->
                <div class="flex items-center gap-2 px-2 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                        type="button"
                        class="rounded p-2 text-white/60 hover:bg-white/10 hover:text-white"
                        title="عرض"
                        @click.stop="handleDoubleClick(i)"
                    >
                        <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                            />
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                            />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>
