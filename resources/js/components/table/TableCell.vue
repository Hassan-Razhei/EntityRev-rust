<script setup lang="ts">
import { computed, inject } from 'vue';

import type { ColumnAlign } from '../../composables/tableContracts';
import { tableContextKey } from './TableShell.vue';

const props = withDefaults(
    defineProps<{
        align?: ColumnAlign;
        mono?: boolean;
        truncate?: boolean;
    }>(),
    {
        align: 'start',
        mono: false,
        truncate: false,
    },
);

const context = inject(tableContextKey, null);
const density = computed(() => context?.value.density ?? 'comfortable');
const paddingClass = computed(() => (density.value === 'compact' ? 'px-3 py-1.5' : 'px-4 py-3'));

const alignClass: Record<ColumnAlign, string> = {
    start: 'text-start',
    center: 'text-center',
    end: 'text-end',
};
</script>

<template>
    <td
        :dir="mono ? 'ltr' : undefined"
        :class="[
            'align-middle text-sm text-zinc-300',
            paddingClass,
            alignClass[props.align],
            mono ? 'font-mono text-xs' : '',
            truncate ? 'truncate' : '',
        ]"
    >
        <slot />
    </td>
</template>
