<script setup lang="ts">
import { computed, inject } from 'vue';

import { statusMetaKey } from '../../../composables/tableContracts';
import type { StatusMeta } from '../../../composables/useAdminCockpit';
import type { CellProps, CellRow } from '../cellRegistry';

const props = withDefaults(defineProps<CellProps<CellRow> & { compact?: boolean }>(), {
    compact: false,
});

// The cockpit page provides the backend status map once; a bare badge still
// renders the raw status when the table is used outside that page.
const fallbackStatusMeta: StatusMeta = {};
const statusMeta = inject(statusMetaKey, fallbackStatusMeta);

function textOf(value: unknown): string {
    if (value === null || value === undefined) return '';
    return String(value).trim();
}

const status = computed<string>(() => textOf(props.value));
const meta = computed(() => (status.value ? (statusMeta[status.value] ?? null) : null));
const label = computed<string>(() => meta.value?.label ?? status.value);

/** Tint the pill with the backend-provided hex color, mirroring the filter chips. */
function pillStyle(color: string): Record<string, string> {
    return { color, backgroundColor: `${color}1a`, borderColor: `${color}33` };
}
</script>

<template>
    <span
        class="inline-flex max-w-full items-center rounded-full border font-extrabold whitespace-nowrap"
        :class="[
            compact ? 'min-w-0 shrink gap-0.5 px-1 py-0 text-[9px]' : 'gap-1.5 px-2 py-0.5 text-[10px]',
            meta ? '' : 'border-white/10 bg-white/5 text-zinc-400',
        ]"
        :style="meta ? pillStyle(meta.color) : undefined"
        :title="label || undefined"
        dir="auto"
    >
        <span
            class="shrink-0 rounded-full"
            :class="compact ? 'h-1 w-1' : 'h-1.5 w-1.5'"
            :style="{ backgroundColor: meta?.color ?? '#71717a' }"
            aria-hidden="true"
        />
        <span class="min-w-0 truncate">{{ label || '—' }}</span>
    </span>
</template>
