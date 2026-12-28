<script setup lang="ts">
import { computed } from 'vue';

import { useManuscriptStore } from '../../composables/manuscriptStore';

withDefaults(defineProps<{ backHref?: string | null }>(), {
    backHref: null,
});

const store = useManuscriptStore();

const workCode = computed(() => store.manuscript?.work_code?.trim() ?? '');

const toggleVersion = (id: string): void => {
    store.toggleVersionSelection(id);
};

const setShotFromInput = (event: Event): void => {
    const value = Number((event.target as HTMLInputElement).value);

    if (Number.isFinite(value)) {
        store.setShot(value);
    }
};

const setVersionShotFromInput = (versionId: string, event: Event): void => {
    store.setVersionShot(versionId, (event.target as HTMLInputElement).value);
};
</script>

<template>
    <header
        class="absolute inset-x-0 top-0 z-10 flex h-12 items-center justify-between gap-4 bg-gradient-to-b from-black/60 to-transparent px-4 transition-all"
    >
        <!-- Right section: navigation tools -->
        <div class="flex flex-1 items-center gap-4 md:flex-initial">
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

            <!-- Work title & work code -->
            <div class="mr-2 flex flex-col text-white/90">
                <span class="max-w-[200px] truncate text-[14px] font-bold">{{ store.manuscript?.title }}</span>
                <span class="font-mono text-[9px] uppercase tracking-widest text-white/40">{{ workCode }}</span>
            </div>

            <div class="mx-2 h-6 w-px bg-white/10" />

            <!-- Versions / copies list -->
            <div
                class="flex items-center gap-1 overflow-hidden rounded-full border border-white/5 bg-white/5 p-1 backdrop-blur-sm"
            >
                <div
                    v-for="version in store.allVersions"
                    :key="version.id"
                    class="flex items-center rounded-full transition-all"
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
                        type="number"
                        min="1"
                        class="w-10 rounded border-none bg-black/20 px-1 py-0.5 text-center font-mono text-[10px] text-white outline-none placeholder:text-stone-500 focus:ring-1 focus:ring-white/30"
                        placeholder="#"
                        @input="setVersionShotFromInput(version.id, $event)"
                        @click.stop
                    />
                </div>
            </div>

            <div class="hidden h-4 w-px bg-white/10 md:block" />

            <!-- Shot input -->
            <div class="group flex cursor-text items-center gap-2">
                <span class="hidden text-[12px] text-stone-400 transition-colors group-hover:text-stone-200 sm:inline">
                    لقطة
                </span>
                <div class="relative">
                    <input
                        :value="store.shotNumber"
                        type="number"
                        :max="store.totalPages"
                        min="1"
                        class="w-12 border-b border-white/20 bg-transparent p-0 text-center text-[14px] font-bold text-stone-200 outline-none transition-colors placeholder:text-stone-600 focus:border-blue-400"
                        placeholder="#"
                        @change="setShotFromInput"
                    />
                </div>
                <span class="text-[12px] text-stone-500">/ {{ store.totalPages }}</span>
            </div>
        </div>

        <!-- Left section: view options -->
        <div class="flex items-center gap-4">
            <!-- View modes -->
            <div class="flex items-center rounded-full border border-white/5 bg-white/5 p-1 backdrop-blur-sm">
                <button
                    type="button"
                    class="flex h-8 w-8 items-center justify-center rounded-full transition-all"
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
                    class="flex h-8 w-8 items-center justify-center rounded-full transition-all"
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
                    class="flex h-8 w-8 items-center justify-center rounded-full transition-all"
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

            <div class="h-4 w-px bg-white/10" />

            <!-- Compare switcher -->
            <div class="flex items-center gap-3">
                <button
                    type="button"
                    class="text-[13px] transition-colors focus:outline-none"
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
                    class="text-[13px] transition-colors focus:outline-none"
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
