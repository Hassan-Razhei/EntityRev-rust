<script setup lang="ts" generic="T extends { id: string }">
// ─── Bulk actions ──────────────────────────────────────────────────────
// The selection bar above a table. It only announces intent: `execute` hands
// the chosen action to the page, which owns confirmation and the request.

import { computed } from 'vue';

import type { BulkAction } from '../../composables/tableContracts';

const props = defineProps<{
    selectedRows: T[];
    actions: BulkAction<T>[];
}>();

const emit = defineEmits<{
    execute: [action: BulkAction<T>];
    clear: [];
}>();

const isVisible = computed(() => props.selectedRows.length > 0 && props.actions.length > 0);
</script>

<template>
    <div
        v-if="isVisible"
        role="toolbar"
        aria-label="إجراءات جماعية على الصفوف المحددة"
        class="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2"
    >
        <span class="text-[11px] font-extrabold text-emerald-300">
            {{ selectedRows.length.toLocaleString() }} محدد
        </span>

        <span class="h-4 w-px bg-white/10" aria-hidden="true" />

        <button
            v-for="action in props.actions"
            :key="action.key"
            type="button"
            class="rounded-lg border px-2.5 py-1 text-[10px] font-extrabold transition focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            :class="
                action.danger
                    ? 'border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
            "
            @click="emit('execute', action)"
        >
            {{ action.label }}
        </button>

        <button
            type="button"
            class="ms-auto rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-extrabold text-zinc-400 transition hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            @click="emit('clear')"
        >
            مسح التحديد
        </button>
    </div>
</template>
