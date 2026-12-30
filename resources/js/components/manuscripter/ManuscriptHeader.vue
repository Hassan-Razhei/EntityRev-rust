<script setup lang="ts">
import { computed } from 'vue';

import { useManuscriptStore } from '../../composables/manuscriptStore';

withDefaults(defineProps<{ backHref?: string | null }>(), {
    backHref: null,
});

const store = useManuscriptStore();

const title = computed(() => store.manuscript?.original_title?.trim() || store.manuscript?.title || '');

const toggleVersion = (id: string): void => {
    store.toggleVersionSelection(id);
};

const setShotFromInput = (event: Event): void => {
    const target = event.target as HTMLInputElement;
    const value = Number(target.value);

    if (Number.isFinite(value)) {
        store.setShot(value);
    }

    target.value = String(store.shotNumber);
};

const setVersionShotFromInput = (versionId: string, event: Event): void => {
    store.setVersionShot(versionId, (event.target as HTMLInputElement).value);
};
</script>

<template>
    <header
        class="absolute inset-x-0 top-0 z-10 flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-gradient-to-b from-black/60 to-transparent px-3 py-2 transition-all md:h-12 md:flex-nowrap md:gap-4 md:px-4 md:py-0"
    >
        <!-- Right section: navigation tools -->
        <div
            class="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-x-2 gap-y-1.5 md:basis-auto md:flex-initial md:flex-nowrap md:gap-4"
        >
            <a
                v-if="backHref"
                :href="backHref"
                data-test="manuscript-back"
                class="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 text-[11px] font-bold text-stone-200 transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-400/50 focus-visible:outline-none"
                title="رجوع"
                aria-label="رجوع"
            >
                <svg
                    class="h-3.5 w-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                </svg>
                <span class="hidden sm:inline">رجوع</span>
            </a>

            <!-- Work title -->
            <div class="mr-2 flex min-w-0 items-center text-white/90">
                <span class="max-w-[42vw] truncate text-[14px] font-bold md:max-w-[200px]" :title="title">
                    {{ title }}
                </span>
            </div>

            <div class="mx-2 hidden h-6 w-px bg-white/10 md:block" />

            <!-- Versions / copies list -->
            <div
                class="flex max-w-[58vw] items-center gap-1 overflow-x-auto rounded-full border border-white/5 bg-white/5 p-1 backdrop-blur-sm md:max-w-none md:overflow-hidden"
            >
                <div
                    v-for="version in store.allVersions"
                    :key="version.id"
                    class="flex shrink-0 items-center rounded-full transition-all"
                    :class="
                        store.selectedVersionIds.includes(version.id)
                            ? 'bg-blue-600 pl-1 pr-3 py-1 text-white shadow-sm'
                            : 'cursor-pointer px-3 py-1 text-stone-400 hover:bg-white/5 hover:text-stone-200'
                    "
                    @click="!store.selectedVersionIds.includes(version.id) ? toggleVersion(version.id) : undefined"
                >
                    <span
                        v-if="store.selectedVersionIds.includes(version.id)"
                        class="mr-2 cursor-pointer opacity-80 hover:opacity-100"
                        @click.stop="toggleVersion(version.id)"
                    >
                        ✕
                    </span>

                    <span class="mr-2 whitespace-nowrap text-[11px] font-medium">{{ version.name }}</span>

                    <input
                        v-if="store.selectedVersionIds.includes(version.id)"
                        :value="store.getVersionShot(version.id)"
                        :aria-label="`رقم لقطة ${version.name}`"
                        :title="`رقم لقطة ${version.name}`"
                        type="number"
                        min="1"
                        class="w-10 rounded border-none bg-black/20 px-1 py-0.5 text-center font-mono text-[10px] text-white outline-none placeholder:text-stone-500 focus:ring-1 focus:ring-white/30"
                        placeholder="#"
                        @input="setVersionShotFromInput(version.id, $event)"
                        @click.stop
                    />
                </div>
            </div>

            <div v-if="!store.isCompareMode" class="hidden h-4 w-px bg-white/10 md:block" />

            <!-- Shot input (shared single-view control; compare mode uses per-copy inputs) -->
            <div v-if="!store.isCompareMode" class="group flex shrink-0 cursor-text items-center gap-2">
                <span class="hidden text-[12px] text-stone-400 transition-colors group-hover:text-stone-200 sm:inline">
                    لقطة
                </span>
                <div class="relative">
                    <input
                        :value="store.shotNumber"
                        type="number"
                        :max="store.totalPages"
                        min="1"
                        aria-label="رقم اللقطة"
                        title="رقم اللقطة"
                        class="w-12 border-b border-white/20 bg-transparent p-0 text-center text-[14px] font-bold text-stone-200 outline-none transition-colors placeholder:text-stone-600 focus:border-blue-400"
                        placeholder="#"
                        @change="setShotFromInput"
                    />
                </div>
                <span class="text-[12px] text-stone-500">/ {{ store.totalPages }}</span>
            </div>
        </div>

        <!-- Left section: view options -->
        <div class="flex w-full shrink-0 items-center justify-between gap-2 md:w-auto md:justify-start md:gap-4">
            <!-- View modes -->
            <div class="flex items-center rounded-full border border-white/5 bg-white/5 p-1 backdrop-blur-sm">
                <button
                    type="button"
                    class="flex h-8 w-8 items-center justify-center rounded-full transition-all focus-visible:ring-2 focus-visible:ring-indigo-400/60 focus-visible:outline-none"
                    :aria-pressed="store.viewMode === 'list'"
                    :class="
                        store.viewMode === 'list'
                            ? 'bg-indigo-500 text-white shadow-sm'
                            : 'text-stone-400 hover:bg-white/5 hover:text-stone-200'
                    "
                    title="القراءة العمودية"
                    @click="store.viewMode = 'list'"
                >
                    <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                        <rect width="20" height="12" x="2" y="6" rx="2" />
                    </svg>
                </button>

                <button
                    type="button"
                    class="flex h-8 w-8 items-center justify-center rounded-full transition-all focus-visible:ring-2 focus-visible:ring-indigo-400/60 focus-visible:outline-none"
                    :aria-pressed="store.viewMode === 'grid'"
                    :class="
                        store.viewMode === 'grid'
                            ? 'bg-indigo-500 text-white shadow-sm'
                            : 'text-stone-400 hover:bg-white/5 hover:text-stone-200'
                    "
                    title="عرض الشبكة"
                    @click="store.viewMode = 'grid'"
                >
                    <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                        <rect width="7" height="7" x="3" y="3" rx="1" />
                        <rect width="7" height="7" x="14" y="3" rx="1" />
                        <rect width="7" height="7" x="14" y="14" rx="1" />
                        <rect width="7" height="7" x="3" y="14" rx="1" />
                    </svg>
                </button>

                <button
                    type="button"
                    class="flex h-8 w-8 items-center justify-center rounded-full transition-all focus-visible:ring-2 focus-visible:ring-indigo-400/60 focus-visible:outline-none"
                    :aria-pressed="store.viewMode === 'default'"
                    :class="
                        store.viewMode === 'default'
                            ? 'bg-indigo-500 text-white shadow-sm'
                            : 'text-stone-400 hover:bg-white/5 hover:text-stone-200'
                    "
                    title="الفهرس"
                    @click="store.viewMode = 'default'"
                >
                    <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                        <line x1="8" x2="21" y1="6" y2="6" />
                        <line x1="8" x2="21" y1="12" y2="12" />
                        <line x1="8" x2="21" y1="18" y2="18" />
                        <line x1="3" x2="3.01" y1="6" y2="6" />
                        <line x1="3" x2="3.01" y1="12" y2="12" />
                        <line x1="3" x2="3.01" y1="18" y2="18" />
                    </svg>
                </button>
            </div>

            <div class="hidden h-4 w-px bg-white/10 md:block" />

            <!-- Compare switcher -->
            <div class="flex items-center gap-2 md:gap-3">
                <button
                    type="button"
                    class="text-[13px] transition-colors focus-visible:ring-2 focus-visible:ring-indigo-400/60 focus-visible:outline-none"
                    :aria-pressed="!store.isCompareMode"
                    :class="
                        !store.isCompareMode
                            ? 'font-bold text-stone-200'
                            : 'font-medium text-stone-500 hover:text-stone-300'
                    "
                    @click="store.setCompareMode(false)"
                >
                    مفرد
                </button>
                <button
                    type="button"
                    class="text-[13px] transition-colors focus-visible:ring-2 focus-visible:ring-indigo-400/60 focus-visible:outline-none"
                    :aria-pressed="store.isCompareMode"
                    :class="
                        store.isCompareMode
                            ? 'font-bold text-indigo-400'
                            : 'font-medium text-stone-500 hover:text-stone-300'
                    "
                    @click="store.setCompareMode(true)"
                >
                    مقارنة
                </button>
            </div>
        </div>
    </header>
</template>
