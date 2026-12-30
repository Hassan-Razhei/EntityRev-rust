<template>
    <div
        v-if="rows.length === 0"
        role="status"
        class="rounded-2xl border border-white/10 bg-white/5 px-5 py-12 text-center text-sm text-gray-500 dark:text-zinc-400"
    >
        {{ empty }}
    </div>
    <div v-else class="overflow-x-auto rounded-2xl border border-white/10 bg-white/5">
        <table :class="['w-full text-right text-sm', minWidthClass ?? 'min-w-[48rem]']">
            <thead class="border-b border-white/10 bg-black/20 text-xs text-gray-500 dark:text-zinc-400">
                <tr>
                    <th v-for="column in columns" :key="column.key" :class="column.headerClass ?? 'px-5 py-4'">
                        <slot :name="`header-${column.key}`">{{ column.label }}</slot>
                    </th>
                </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
                <tr v-for="row in rows" :key="row.id" class="transition hover:bg-white/5">
                    <td v-for="column in columns" :key="column.key" :class="column.cellClass ?? 'px-5 py-4'">
                        <slot :name="`cell-${column.key}`" :row="row">
                            {{ cellValue(row, column.key) }}
                        </slot>
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<script setup lang="ts" generic="T extends { id: string }">
import type { IndexColumn } from '../../composables/resourceIndex';

defineProps<{
    columns: IndexColumn[];
    rows: T[];
    empty: string;
    minWidthClass?: string;
}>();

function cellValue(row: T, key: string): unknown {
    return (row as Record<string, unknown>)[key];
}
</script>
