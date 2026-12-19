<script lang="ts">
import type { ComputedRef, InjectionKey } from 'vue';

import type { TableDensity } from '../../composables/tableContracts';

// ─── Table context ─────────────────────────────────────────────────────────
// Density and sticky-header state are provided once by the shell and read by
// the header and body primitives, so toggling density re-renders every cell
// without threading props through each row.

export interface TableContext {
    density: TableDensity;
    stickyHeader: boolean;
}

export const tableContextKey: InjectionKey<ComputedRef<TableContext>> = Symbol('table-context');
</script>

<script setup lang="ts">
import { computed, provide } from 'vue';

const props = withDefaults(
    defineProps<{
        density?: TableDensity;
        stickyHeader?: boolean;
        caption?: string;
    }>(),
    {
        density: 'comfortable',
        stickyHeader: false,
        caption: '',
    },
);

provide(
    tableContextKey,
    computed<TableContext>(() => ({ density: props.density, stickyHeader: props.stickyHeader })),
);
</script>

<template>
    <div class="w-full overflow-x-auto rounded-2xl border border-white/10 bg-[var(--cockpit-surface)]">
        <table class="w-full border-collapse text-start text-sm text-zinc-300">
            <caption
                v-if="caption || $slots.caption"
                class="border-b border-white/5 px-4 py-3 text-start text-xs font-bold text-zinc-500"
            >
                <slot name="caption">{{ caption }}</slot>
            </caption>
            <slot />
        </table>
    </div>
</template>
