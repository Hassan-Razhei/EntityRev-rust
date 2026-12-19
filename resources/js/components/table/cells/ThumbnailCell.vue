<script setup lang="ts">
import { computed } from 'vue';

import type { CellProps, CellRow } from '../cellRegistry';

const props = withDefaults(
    defineProps<CellProps<CellRow> & { labelField?: string; coverField?: string; compact?: boolean }>(),
    {
        labelField: 'title',
        coverField: 'has_cover',
        compact: false,
    },
);

function textOf(value: unknown): string {
    if (value === null || value === undefined) return '';
    return String(value).trim();
}

const label = computed<string>(() => textOf(props.row[props.labelField]) || textOf(props.value));

/** First code point of the label (surrogate-pair safe); `#` for an empty label. */
const initial = computed<string>(() => Array.from(label.value)[0] ?? '#');

const hasCover = computed<boolean>(() => {
    const raw = props.row[props.coverField];

    return raw === true || raw === 1 || raw === '1';
});
</script>

<template>
    <span
        class="relative inline-flex shrink-0 items-center justify-center border border-white/10 bg-linear-to-br from-emerald-500/25 via-emerald-500/5 to-sky-500/15 font-black text-emerald-300"
        :class="compact ? 'h-6 w-6 rounded-md text-[9px]' : 'h-9 w-9 rounded-xl text-xs'"
        role="img"
        :aria-label="label || 'بدون عنوان'"
        :title="label || undefined"
        dir="auto"
    >
        {{ initial }}
        <span
            v-if="hasCover"
            class="absolute -bottom-0.5 -end-0.5 rounded-full border-2 border-[var(--cockpit-surface)] bg-emerald-400"
            :class="compact ? 'h-2 w-2' : 'h-2.5 w-2.5'"
            aria-hidden="true"
        />
    </span>
</template>
