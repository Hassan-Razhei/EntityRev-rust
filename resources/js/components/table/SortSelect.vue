<script setup lang="ts">
// ─── Sort select ─────────────────────────────────────────────────────────
// The parent passes the backend's real sort whitelist as `SortOption[]`; this
// control renders exactly those options (plus the empty "default" state) and
// emits the chosen label with its direction.

import { computed } from 'vue';

import type { SortOption } from '../../composables/tableContracts';

const props = defineProps<{
    options: SortOption[];
    sort: string | null;
    direction: 'asc' | 'desc' | null;
}>();

const emit = defineEmits<{
    'update:sort': [sort: string | null, direction: 'asc' | 'desc' | null];
}>();

/** Options are identified by label + direction, so two directions of the same label stay distinct. */
function optionValue(option: SortOption): string {
    return `${option.sort}:${option.direction}`;
}

const currentValue = computed<string>(() => {
    const exact = props.options.find((option) => option.sort === props.sort && option.direction === props.direction);
    if (exact) return optionValue(exact);

    // A backend default direction may leave `direction` empty in the URL.
    const byLabel = props.direction === null ? props.options.find((option) => option.sort === props.sort) : undefined;

    return byLabel ? optionValue(byLabel) : '';
});

function onChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const option = props.options.find((candidate) => optionValue(candidate) === value) ?? null;

    emit('update:sort', option?.sort ?? null, option?.direction ?? null);
}
</script>

<template>
    <label class="flex items-center gap-1.5 text-[10px] font-extrabold text-zinc-500">
        <span>الترتيب</span>
        <select
            :value="currentValue"
            class="max-w-56 rounded-lg border border-white/10 bg-[var(--cockpit-surface)] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 transition focus:border-emerald-500/40 focus-visible:ring-2 focus-visible:ring-emerald-500/30 focus-visible:outline-none"
            @change="onChange"
        >
            <option value="">الافتراضي</option>
            <option v-for="option in props.options" :key="optionValue(option)" :value="optionValue(option)">
                {{ option.label }}
            </option>
        </select>
    </label>
</template>
