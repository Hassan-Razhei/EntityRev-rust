<script setup lang="ts">
import { computed } from 'vue';

import type { CellProps, CellRow } from '../cellRegistry';

const props = defineProps<CellProps<CellRow>>();

const text = computed<string>(() => {
    if (props.value === null || props.value === undefined) return '';
    return String(props.value).trim();
});
</script>

<template>
    <span v-if="text" class="inline-flex items-center gap-1.5 whitespace-nowrap text-zinc-400">
        <svg
            class="h-3.5 w-3.5 shrink-0 text-zinc-500"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
        </svg>
        <span dir="auto">{{ text }}</span>
    </span>
    <span v-else class="text-zinc-600">—</span>
</template>
