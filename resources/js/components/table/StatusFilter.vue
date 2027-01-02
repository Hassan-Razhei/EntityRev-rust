<script setup lang="ts">
// ─── Status filter ───────────────────────────────────────────────────────
// A wrapping row of status chips built from the real backend values
// (`assetStatuses`) and their metadata (`statusMeta`). The "الكل" chip clears
// the filter; per-status counters are read from the flat KPI map when the
// parent passes it (`{assetKey}_{status}` keys).

import type { CockpitStats, StatusMeta, StatusMetaEntry } from '../../composables/useAdminCockpit';

const props = withDefaults(
    defineProps<{
        statuses: string[];
        modelValue: string | null;
        statusMeta: StatusMeta;
        /** Flat KPI map (`{asset}_{status}` counters); optional. */
        stats?: CockpitStats;
        /** Asset key used to read counters out of `stats` (e.g. `books`). */
        assetKey?: string;
        /** Optional count shown on the "الكل" chip. */
        total?: number | null;
        /** When false, chips stay on one line for an overflow-x-auto container. */
        wrap?: boolean;
    }>(),
    {
        wrap: true,
    },
);

const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>();

function metaFor(status: string): StatusMetaEntry | null {
    return props.statusMeta[status] ?? null;
}

function statusLabel(status: string): string {
    return metaFor(status)?.label ?? status;
}

function statusCount(status: string): number | null {
    if (!props.stats || !props.assetKey) return null;
    return props.stats[`${props.assetKey}_${status}`] ?? null;
}

/** Tint a chip with the status color from the backend metadata. */
function activeStyle(status: string): Record<string, string> {
    const color = metaFor(status)?.color ?? '#34d399';

    return { color, backgroundColor: `${color}1a`, borderColor: `${color}33` };
}

function dotStyle(status: string): Record<string, string> {
    return { backgroundColor: metaFor(status)?.color ?? '#71717a' };
}
</script>

<template>
    <div
        :class="wrap ? 'flex max-w-full flex-wrap items-center gap-1.5' : 'flex w-max items-center gap-1.5'"
        role="group"
        aria-label="تصفية حسب الحالة"
    >
        <button
            type="button"
            class="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-extrabold transition focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            :class="
                modelValue === null
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/10 bg-white/5 text-zinc-400 hover:text-white'
            "
            :aria-pressed="modelValue === null"
            @click="emit('update:modelValue', null)"
        >
            الكل
            <span v-if="total !== null && total !== undefined" class="tabular-nums opacity-70">
                {{ total.toLocaleString() }}
            </span>
        </button>

        <button
            v-for="status in statuses"
            :key="status"
            type="button"
            class="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-extrabold transition focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            :class="modelValue === status ? '' : 'border-white/10 bg-white/5 text-zinc-400 hover:text-white'"
            :style="modelValue === status ? activeStyle(status) : undefined"
            :aria-pressed="modelValue === status"
            @click="emit('update:modelValue', status)"
        >
            <span class="h-1.5 w-1.5 shrink-0 rounded-full" :style="dotStyle(status)" aria-hidden="true" />
            {{ statusLabel(status) }}
            <span v-if="statusCount(status) !== null" class="tabular-nums opacity-70">
                {{ statusCount(status)?.toLocaleString() }}
            </span>
        </button>
    </div>
</template>
