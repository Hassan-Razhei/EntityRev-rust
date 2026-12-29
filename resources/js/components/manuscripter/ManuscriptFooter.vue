<script setup lang="ts">
import { useManuscriptStore } from '../../composables/manuscriptStore';

const store = useManuscriptStore();
</script>

<template>
    <footer
        class="absolute inset-x-0 bottom-0 z-10 flex h-12 w-full items-center gap-4 bg-gradient-to-t from-black/80 to-transparent px-4 transition-all"
        :class="{ 'justify-end': store.isCompareMode }"
    >
        <!-- Filmstrip (compare mode uses per-copy shot inputs in the header) -->
        <div
            v-if="!store.isCompareMode"
            class="flex h-full flex-1 items-center justify-start gap-1.5 overflow-x-auto py-0.5 md:justify-center md:gap-2"
            dir="ltr"
        >
            <button
                v-for="i in store.totalPages"
                :key="i"
                type="button"
                class="flex h-9 w-7 flex-shrink-0 items-center justify-center rounded-sm border border-white/10 text-[9px] font-bold shadow-sm transition-all hover:-translate-y-0.5 md:h-10 md:w-8"
                :class="
                    i === store.shotNumber
                        ? 'bg-blue-600 text-white ring-1 ring-blue-400 ring-offset-1 ring-offset-black'
                        : 'bg-white/5 text-stone-400 hover:bg-white/10 hover:text-stone-200'
                "
                @click="store.setShot(i)"
            >
                {{ i }}
            </button>
        </div>

        <!-- Controls & info -->
        <div
            class="flex h-8 shrink-0 items-center gap-3 border-l border-white/10 pl-3"
            :class="{ 'border-l-0 pl-0': store.isCompareMode }"
        >
            <!-- Zoom controls -->
            <div
                class="flex items-center gap-1 rounded-full border border-white/5 bg-white/5 px-1.5 py-0.5 backdrop-blur-sm"
            >
                <button
                    type="button"
                    class="flex h-5 w-5 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-white/10 hover:text-stone-200 disabled:cursor-not-allowed disabled:opacity-40"
                    title="تصغير"
                    aria-label="تصغير"
                    :disabled="store.zoomLevel <= 0.5"
                    @click="store.zoomOut()"
                >
                    <svg class="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                        <path d="M5 12h14" />
                    </svg>
                </button>
                <button
                    type="button"
                    class="w-10 text-center font-mono text-[10px] font-bold text-stone-300 transition-colors hover:text-white"
                    title="إعادة تعيين التكبير"
                    aria-label="إعادة تعيين التكبير"
                    @click="store.resetZoom()"
                >
                    {{ Math.round(store.zoomLevel * 100) }}%
                </button>
                <button
                    type="button"
                    class="flex h-5 w-5 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-white/10 hover:text-stone-200 disabled:cursor-not-allowed disabled:opacity-40"
                    title="تكبير"
                    aria-label="تكبير"
                    :disabled="store.zoomLevel >= 3"
                    @click="store.zoomIn()"
                >
                    <svg class="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                        <path d="M5 12h14" />
                        <path d="M12 5v14" />
                    </svg>
                </button>
            </div>

            <!-- Page number -->
            <div v-if="!store.isCompareMode" class="flex flex-col items-end gap-0.5 leading-none">
                <span class="text-[9px] font-bold uppercase tracking-wider text-stone-500">لقطة</span>
                <span class="font-mono text-xs font-bold text-stone-300">#{{ store.shotNumber }}</span>
            </div>
        </div>
    </footer>
</template>
