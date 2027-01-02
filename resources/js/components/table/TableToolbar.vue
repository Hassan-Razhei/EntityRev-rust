<script setup lang="ts">
// ─── Table toolbar ──────────────────────────────────────────────────────
// The container above a table: a debounced search field, the page-size
// select and the clear-filters button, with slots for the filter controls
// (default) and page-level actions.

import { computed, ref, watch } from 'vue';

import type { TableViewMode } from '../../composables/tableContracts';
import { useDebouncedCallback } from '../../composables/useTableQuery';

const props = withDefaults(
    defineProps<{
        search: string;
        placeholder?: string;
        perPage: number;
        perPageOptions?: number[];
        showSearch?: boolean;
        showPerPage?: boolean;
        activeFilters?: boolean;
        /** View-mode toggle is only offered when the asset has cards. */
        cardsAvailable?: boolean;
        viewMode?: TableViewMode;
        /** Rendered inside a parent card: keep the controls, drop the standalone card chrome. */
        embedded?: boolean;
    }>(),
    {
        placeholder: 'ابحث…',
        perPageOptions: () => [25, 50, 100],
        showSearch: true,
        showPerPage: true,
        activeFilters: false,
        cardsAvailable: false,
        viewMode: 'table',
        embedded: false,
    },
);

const emit = defineEmits<{
    search: [term: string];
    'update:perPage': [perPage: number];
    'update:viewMode': [mode: TableViewMode];
    clear: [];
}>();

const term = ref(props.search);

const debouncedSearch = useDebouncedCallback((value: string) => emit('search', value), 300);

// The parent can change the term on its own (clearing filters, for example):
// mirror it into the field and drop any pending debounce instead of emitting
// the search back.
watch(
    () => props.search,
    (value) => {
        if (value === term.value) return;

        debouncedSearch.cancel();
        term.value = value;
    },
);

const perPageChoices = computed<number[]>(() => {
    if (props.perPageOptions.includes(props.perPage)) return props.perPageOptions;

    return [...props.perPageOptions, props.perPage].sort((a, b) => a - b);
});

function onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;

    term.value = value;
    debouncedSearch(value);
}

function submitSearch(): void {
    debouncedSearch.flush();
}

function clearSearch(): void {
    debouncedSearch.cancel();
    term.value = '';
    emit('search', '');
}

function onPerPageChange(event: Event): void {
    emit('update:perPage', Number((event.target as HTMLSelectElement).value));
}
</script>

<template>
    <div
        :class="
            embedded
                ? 'min-w-0 space-y-2 lg:space-y-1.5'
                : 'space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3'
        "
    >
        <div class="flex flex-wrap items-center gap-2" :class="embedded ? 'lg:flex-nowrap' : ''">
            <div v-if="showSearch" class="relative flex-1" :class="embedded ? 'min-w-32' : 'min-w-48'">
                <span
                    class="pointer-events-none absolute inset-y-0 start-3 flex items-center text-zinc-500"
                    aria-hidden="true"
                >
                    <svg
                        class="h-4 w-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    >
                        <circle cx="11" cy="11" r="7" />
                        <path d="m20 20-3.5-3.5" />
                    </svg>
                </span>

                <input
                    :value="term"
                    type="text"
                    role="searchbox"
                    :placeholder="placeholder"
                    aria-label="البحث في القائمة"
                    class="w-full rounded-xl border border-white/10 bg-[var(--cockpit-surface)] py-2 pe-8 ps-9 text-xs font-bold text-zinc-200 transition placeholder:text-zinc-600 focus:border-emerald-500/40 focus-visible:ring-2 focus-visible:ring-emerald-500/30 focus-visible:outline-none"
                    @input="onSearchInput"
                    @keydown.enter.prevent="submitSearch"
                />

                <button
                    v-if="term"
                    type="button"
                    aria-label="مسح البحث"
                    class="absolute inset-y-0 end-2 my-auto flex h-5 w-5 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                    @click="clearSearch"
                >
                    <span aria-hidden="true">×</span>
                </button>
            </div>

            <label v-if="showPerPage" class="flex items-center gap-1.5 text-[10px] font-extrabold text-zinc-500">
                لكل صفحة
                <select
                    :value="perPage"
                    aria-label="عدد الصفوف لكل صفحة"
                    class="rounded-lg border border-white/10 bg-[var(--cockpit-surface)] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 transition focus:border-emerald-500/40 focus-visible:ring-2 focus-visible:ring-emerald-500/30 focus-visible:outline-none"
                    @change="onPerPageChange"
                >
                    <option v-for="size in perPageChoices" :key="size" :value="size">{{ size }}</option>
                </select>
            </label>

            <div
                v-if="cardsAvailable || activeFilters || $slots['toolbar-actions']"
                class="ms-auto flex shrink-0 flex-wrap items-center gap-2"
            >
                <div
                    v-if="cardsAvailable"
                    role="group"
                    aria-label="طريقة العرض"
                    class="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.03] p-0.5"
                >
                    <button
                        type="button"
                        :aria-pressed="viewMode === 'table'"
                        class="rounded-md px-2.5 py-1.5 text-[10px] font-extrabold transition focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                        :class="
                            viewMode === 'table'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'text-zinc-400 hover:text-white'
                        "
                        @click="emit('update:viewMode', 'table')"
                    >
                        جدول
                    </button>
                    <button
                        type="button"
                        :aria-pressed="viewMode === 'cards'"
                        class="rounded-md px-2.5 py-1.5 text-[10px] font-extrabold transition focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                        :class="
                            viewMode === 'cards'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'text-zinc-400 hover:text-white'
                        "
                        @click="emit('update:viewMode', 'cards')"
                    >
                        بطاقات
                    </button>
                </div>

                <button
                    v-if="activeFilters"
                    type="button"
                    class="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] font-extrabold text-zinc-400 transition hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                    @click="emit('clear')"
                >
                    مسح الفلاتر
                </button>

                <template v-if="$slots['toolbar-actions']">
                    <slot name="toolbar-actions" />
                </template>
            </div>
        </div>

        <div
            v-if="$slots.default || $slots.actions"
            :class="
                embedded
                    ? 'flex min-w-0 flex-col gap-2 lg:gap-1.5'
                    : 'flex flex-wrap items-center gap-2 border-t border-white/5 pt-3'
            "
        >
            <slot />
            <div v-if="$slots.actions" class="ms-auto flex flex-wrap items-center gap-2">
                <slot name="actions" />
            </div>
        </div>
    </div>
</template>
