<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';

import { internalHref } from '../../../composables/tableContracts';
import type { CellProps, CellRow } from '../cellRegistry';

const props = withDefaults(defineProps<CellProps<CellRow> & { hrefField?: string; labelField?: string }>(), {
    hrefField: 'edit_url',
});

function textOf(value: unknown): string {
    if (value === null || value === undefined) return '';
    return String(value).trim();
}

const href = computed<string | null>(() => internalHref(props.row[props.hrefField]));
const label = computed<string>(() => {
    const fromField = props.labelField ? textOf(props.row[props.labelField]) : '';

    return fromField || textOf(props.value);
});
</script>

<template>
    <Link
        v-if="href"
        :href="href"
        class="inline-flex max-w-full min-w-0 items-center font-bold text-emerald-300 underline-offset-2 transition hover:text-emerald-200 hover:underline focus-visible:rounded focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
        :title="label || undefined"
    >
        <span class="truncate" dir="auto">{{ label || href }}</span>
    </Link>
    <span v-else class="inline-block max-w-full truncate align-middle text-zinc-400" :title="label || undefined">
        {{ label || '—' }}
    </span>
</template>
