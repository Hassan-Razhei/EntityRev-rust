<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
    defineProps<{
        columns?: number;
        rows?: number;
        label?: string;
    }>(),
    {
        columns: 4,
        rows: 5,
        label: 'جارٍ تحميل البيانات…',
    },
);

const columnCount = computed(() => Math.max(1, Math.floor(props.columns)));
const rowCount = computed(() => Math.max(1, Math.floor(props.rows)));

const barWidths = ['w-16', 'w-24', 'w-20', 'w-28', 'w-12'] as const;

function barWidth(row: number, column: number): string {
    return barWidths[(row + column) % barWidths.length];
}
</script>

<template>
    <tr aria-busy="true" class="border-b border-white/5">
        <td :colspan="columnCount" class="px-4 py-4">
            <div role="status" aria-live="polite" class="space-y-3">
                <span class="sr-only">{{ label }}</span>
                <div v-for="row in rowCount" :key="row" class="flex items-center gap-4" aria-hidden="true">
                    <span
                        v-for="column in columnCount"
                        :key="column"
                        class="h-3 animate-pulse rounded-full bg-white/10 motion-reduce:animate-none"
                        :class="column === columnCount ? 'flex-1' : barWidth(row, column)"
                    />
                </div>
            </div>
        </td>
    </tr>
</template>
