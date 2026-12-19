<script setup lang="ts">
import { computed, inject } from 'vue';

import type { ColumnAlign } from '../../composables/tableContracts';
import { tableContextKey } from './TableShell.vue';

const props = withDefaults(
    defineProps<{
        label?: string;
        sortable?: boolean;
        sortDirection?: 'asc' | 'desc' | null;
        align?: ColumnAlign;
    }>(),
    {
        label: '',
        sortable: false,
        sortDirection: null,
        align: 'start',
    },
);

const emit = defineEmits<{ sort: [direction: 'asc' | 'desc'] }>();

const context = inject(tableContextKey, null);
const density = computed(() => context?.value.density ?? 'comfortable');
const sticky = computed(() => context?.value.stickyHeader ?? false);
const paddingClass = computed(() => (density.value === 'compact' ? 'px-3 py-2' : 'px-4 py-3'));

const alignClass: Record<ColumnAlign, string> = {
    start: 'text-start',
    center: 'text-center',
    end: 'text-end',
};

const ariaSort = computed<'none' | 'ascending' | 'descending' | undefined>(() => {
    if (!props.sortable) return undefined;
    if (props.sortDirection === 'asc') return 'ascending';
    if (props.sortDirection === 'desc') return 'descending';
    return 'none';
});

function onSort(): void {
    if (!props.sortable) return;
    emit('sort', props.sortDirection === 'asc' ? 'desc' : 'asc');
}
</script>

<template>
    <th
        scope="col"
        :aria-sort="ariaSort"
        :class="[
            'bg-[var(--cockpit-surface)] text-[11px] font-extrabold text-zinc-500',
            paddingClass,
            alignClass[props.align],
            sticky ? 'sticky top-0 z-10' : '',
        ]"
    >
        <button
            v-if="sortable"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            @click="onSort"
        >
            <slot>{{ label }}</slot>
            <svg
                class="h-3 w-3 shrink-0"
                :class="sortDirection ? 'text-emerald-400' : 'text-zinc-600'"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path v-if="sortDirection === 'asc'" d="m18 15-6-6-6 6" />
                <path v-else-if="sortDirection === 'desc'" d="m6 9 6 6 6-6" />
                <template v-else>
                    <path d="m8 9 4-4 4 4" />
                    <path d="m8 15 4 4 4-4" />
                </template>
            </svg>
        </button>
        <slot v-else>{{ label }}</slot>
    </th>
</template>
