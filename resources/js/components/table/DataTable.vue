<script setup lang="ts" generic="T extends { id: string }">
import { computed, toRef } from 'vue';

import type { ColumnBreakpoint, ColumnDef, SortState, TableDensity } from '../../composables/tableContracts';
import { useRowSelection } from '../../composables/useRowSelection';
import { getCell, type CellComponent } from './cellRegistry';
import TableBody from './TableBody.vue';
import TableCell from './TableCell.vue';
import TableEmptyState from './TableEmptyState.vue';
import TableHead from './TableHead.vue';
import TableHeaderCell from './TableHeaderCell.vue';
import TableLoadingState from './TableLoadingState.vue';
import TableRow from './TableRow.vue';
import TableShell from './TableShell.vue';

const props = withDefaults(
    defineProps<{
        rows: T[];
        columns: ColumnDef<T>[];
        selectedIds?: string[];
        sort?: SortState;
        loading?: boolean;
        density?: TableDensity;
        emptyTitle?: string;
        emptyDescription?: string;
        rowClickable?: boolean;
        selectable?: boolean;
    }>(),
    {
        selectedIds: () => [],
        sort: () => ({ key: null, direction: null }),
        loading: false,
        density: 'comfortable',
        emptyTitle: 'لا توجد بيانات',
        emptyDescription: '',
        rowClickable: false,
        selectable: false,
    },
);

const emit = defineEmits<{
    'update:selectedIds': [ids: string[]];
    sort: [state: SortState];
    'row-click': [row: T];
    'row-action': [payload: { action: string; row: T }];
}>();

// Selection is opt-in through the explicit `selectable` prop: the checkbox
// column (and the indeterminate select-all state) only appears when the
// parent asks for it, so read-only tables stay clean.

const { allSelected, someSelected, isSelected, toggle, toggleAll } = useRowSelection<T>({
    rows: toRef(props, 'rows'),
    getSelectedIds: () => props.selectedIds,
    setSelectedIds: (ids) => emit('update:selectedIds', ids),
});

interface ResolvedColumn {
    def: ColumnDef<T>;
    cell: CellComponent | null;
    hideClass: string;
}

const breakpointClasses: Record<ColumnBreakpoint, string> = {
    sm: 'hidden sm:table-cell',
    md: 'hidden md:table-cell',
    lg: 'hidden lg:table-cell',
    xl: 'hidden xl:table-cell',
};

const resolvedColumns = computed<ResolvedColumn[]>(() =>
    props.columns
        .filter((column) => column.visible !== false)
        .map((column) => ({
            def: column,
            cell: getCell(column.cell) ?? null,
            hideClass: column.hideBelow ? breakpointClasses[column.hideBelow] : '',
        })),
);

/** Header, body and loading skeleton all agree on the visible column count. */
const columnCount = computed<number>(() => Math.max(1, resolvedColumns.value.length + (props.selectable ? 1 : 0)));

const selectAllLabel = computed<string>(() => (allSelected.value ? 'إلغاء تحديد كل الصفوف' : 'تحديد كل الصفوف'));

// `field` is a plain string in the contract (library views pass row unions),
// so the row is read through a Record; dotted fields address nested values such
// as `db.title`. The real shape is checked by the Row interfaces.
function valueOf(row: T, column: ColumnDef<T>): unknown {
    if (!column.field) return '';

    let current: unknown = row;
    for (const segment of column.field.split('.')) {
        if (current === null || current === undefined) return undefined;
        current = (current as Record<string, unknown>)[segment];
    }

    return current;
}

function textOf(value: unknown): string {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'boolean') return value ? 'نعم' : 'لا';

    const text = typeof value === 'object' ? JSON.stringify(value) : String(value).trim();

    return text.trim().length > 0 ? text : '—';
}

function slotNameOf(column: ColumnDef<T>): string {
    return `cell-${column.key}`;
}

function sortDirectionOf(column: ColumnDef<T>): 'asc' | 'desc' | null {
    if (!column.sortKey || props.sort.key !== column.sortKey) return null;
    return props.sort.direction;
}

function onSort(column: ColumnDef<T>, direction: 'asc' | 'desc'): void {
    if (!column.sortKey) return;

    // A first click follows the column's preferred direction (newest/largest
    // first for counts, dates and durations); later clicks toggle asc/desc.
    const nextDirection = sortDirectionOf(column) === null ? (column.sortInitial ?? 'asc') : direction;
    emit('sort', { key: column.sortKey, direction: nextDirection });
}

function onCellAction(row: T, action: string): void {
    emit('row-action', { action, row });
}

function onRowClick(row: T): void {
    if (!props.rowClickable) return;
    emit('row-click', row);
}
</script>

<template>
    <TableShell :density="density">
        <TableHead>
            <TableRow>
                <TableHeaderCell v-if="selectable" class="w-10">
                    <input
                        type="checkbox"
                        class="h-4 w-4 cursor-pointer rounded border border-white/20 bg-white/5 accent-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                        :checked="allSelected"
                        :indeterminate.prop="someSelected"
                        :disabled="rows.length === 0 || loading"
                        :aria-label="selectAllLabel"
                        @change="toggleAll"
                    />
                </TableHeaderCell>

                <TableHeaderCell
                    v-for="resolved in resolvedColumns"
                    :key="resolved.def.key"
                    :label="resolved.def.label"
                    :sortable="Boolean(resolved.def.sortKey)"
                    :sort-direction="sortDirectionOf(resolved.def)"
                    :align="resolved.def.align"
                    :class="[resolved.def.width, resolved.hideClass]"
                    @sort="onSort(resolved.def, $event)"
                />
            </TableRow>
        </TableHead>

        <TableBody>
            <TableLoadingState v-if="loading" :columns="columnCount" />

            <TableRow v-else-if="rows.length === 0">
                <TableCell :colspan="columnCount">
                    <TableEmptyState :title="emptyTitle" :description="emptyDescription">
                        <template v-if="$slots.actions" #actions>
                            <slot name="actions" />
                        </template>
                    </TableEmptyState>
                </TableCell>
            </TableRow>

            <template v-else>
                <TableRow
                    v-for="row in rows"
                    :key="row.id"
                    :selected="isSelected(row)"
                    :clickable="rowClickable"
                    @click="onRowClick(row)"
                >
                    <TableCell v-if="selectable" class="w-10">
                        <input
                            type="checkbox"
                            class="h-4 w-4 cursor-pointer rounded border border-white/20 bg-white/5 accent-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                            :checked="isSelected(row)"
                            :aria-label="`تحديد الصف ${row.id}`"
                            @click.stop
                            @change="toggle(row)"
                        />
                    </TableCell>

                    <TableCell
                        v-for="resolved in resolvedColumns"
                        :key="resolved.def.key"
                        :align="resolved.def.align"
                        :mono="resolved.def.mono"
                        :truncate="resolved.def.truncate"
                        :title="resolved.def.truncate ? textOf(valueOf(row, resolved.def)) : undefined"
                        :class="[resolved.def.class, resolved.def.width, resolved.hideClass]"
                    >
                        <slot
                            v-if="$slots[slotNameOf(resolved.def)]"
                            :name="slotNameOf(resolved.def)"
                            :row="row"
                            :column="resolved.def"
                            :value="valueOf(row, resolved.def)"
                        />
                        <component
                            v-else-if="resolved.cell"
                            :is="resolved.cell"
                            :row="row"
                            :column="resolved.def"
                            :value="valueOf(row, resolved.def)"
                            v-bind="resolved.def.cellProps"
                            @action="onCellAction(row, $event)"
                        />
                        <span v-else>{{ textOf(valueOf(row, resolved.def)) }}</span>
                    </TableCell>
                </TableRow>
            </template>
        </TableBody>
    </TableShell>
</template>
