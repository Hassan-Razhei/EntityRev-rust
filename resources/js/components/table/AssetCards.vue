<script setup lang="ts" generic="T extends { id: string }">
// ─── Asset cards view ──────────────────────────────────────────────────────
// Responsive card grid for one cockpit asset. Every heading, status, badge,
// meta value, description and action comes from a configured real row field;
// missing/empty values are simply omitted instead of getting fallback values.

import { computed, toRef } from 'vue';

import type { CardConfig, CardMetaField, ColumnDef, RowAction } from '../../composables/tableContracts';
import { useRowSelection } from '../../composables/useRowSelection';
import type { CellRow } from './cellRegistry';
import ActionsMenu from './cells/ActionsMenu.vue';
import StatusBadge from './cells/StatusBadge.vue';
import ThumbnailCell from './cells/ThumbnailCell.vue';
import TableEmptyState from './TableEmptyState.vue';

const props = withDefaults(
    defineProps<{
        rows: T[];
        card: CardConfig<T>;
        selectedIds?: string[];
        selectable?: boolean;
        rowActions?: RowAction<T>[];
        rowClickable?: boolean;
        emptyTitle?: string;
        emptyDescription?: string;
    }>(),
    {
        selectedIds: () => [],
        selectable: false,
        rowActions: () => [],
        rowClickable: false,
        emptyTitle: 'لا توجد بيانات',
        emptyDescription: '',
    },
);

const emit = defineEmits<{
    'update:selectedIds': [ids: string[]];
    'row-action': [payload: { action: string; row: T }];
    'row-click': [row: T];
}>();

const { allSelected, someSelected, isSelected, toggle, toggleAll } = useRowSelection<T>({
    rows: toRef(props, 'rows'),
    getSelectedIds: () => props.selectedIds,
    setSelectedIds: (ids) => emit('update:selectedIds', ids),
});

const selectAllLabel = computed(() => (allSelected.value ? 'إلغاء تحديد كل الصفوف' : 'تحديد كل الصفوف'));

const titleColumn: ColumnDef<CellRow> = { key: 'title', label: 'العنوان' };
const statusColumn: ColumnDef<CellRow> = { key: 'status', label: 'الحالة', cell: 'status' };
const actionsColumn: ColumnDef<CellRow> = { key: 'actions', label: 'الإجراءات', cell: 'actions' };

const menuRowActions = computed<RowAction<CellRow>[]>(
    () => (props.rowActions ?? []) as unknown as RowAction<CellRow>[],
);

function readField(row: T, field: string): unknown {
    return (row as unknown as Record<string, unknown>)[field];
}

function asCellRow(row: T): CellRow {
    return row as unknown as CellRow;
}

function textOf(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
    if (typeof value === 'boolean') return value ? 'نعم' : 'لا';

    return '';
}

function titleOf(row: T): string {
    return textOf(readField(row, props.card.titleField));
}

function statusOf(row: T): string {
    return props.card.statusField ? textOf(readField(row, props.card.statusField)) : '';
}

function badgeOf(row: T): string {
    if (!props.card.badgeField) return '';

    const value = readField(row, props.card.badgeField);
    if (value === null || value === undefined) return '';
    if (props.card.badgeFormat) return props.card.badgeFormat(value, row).trim();

    return textOf(value);
}

function descriptionOf(row: T): string {
    return props.card.descriptionField ? textOf(readField(row, props.card.descriptionField)) : '';
}

interface CardMetaItem {
    field: string;
    label: string;
    icon?: string;
    value: string;
    mono: boolean;
}

function metaValue(row: T, field: CardMetaField<T>): string {
    const raw = readField(row, field.field);
    if (raw === null || raw === undefined) return '';
    if (field.format) return field.format(raw, row).trim();

    return textOf(raw);
}

function metaItems(row: T): CardMetaItem[] {
    return (props.card.meta ?? []).flatMap((field) => {
        const value = metaValue(row, field);
        if (!value) return [];

        return [
            {
                field: field.field,
                label: field.label,
                icon: field.icon,
                value,
                mono: field.mono === true,
            },
        ];
    });
}

function onCardAction(row: T, action: string): void {
    emit('row-action', { action, row });
}

/** Ignore clicks that originate from controls nested inside the card. */
function isInteractive(target: EventTarget | null): boolean {
    return (
        target instanceof Element &&
        target.closest('a, button, input, select, textarea, label, [role="button"], [role="link"]') !== null
    );
}

function onCardClick(event: MouseEvent, row: T): void {
    if (!props.rowClickable || isInteractive(event.target)) return;
    emit('row-click', row);
}

function onCardKeydown(event: KeyboardEvent, row: T): void {
    if (!props.rowClickable || event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    emit('row-click', row);
}
</script>

<template>
    <TableEmptyState v-if="rows.length === 0" :title="emptyTitle" :description="emptyDescription">
        <template v-if="$slots.actions" #actions>
            <slot name="actions" />
        </template>
    </TableEmptyState>

    <div v-else class="space-y-1.5">
        <div
            v-if="selectable"
            class="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.02] px-2 py-1"
        >
            <input
                type="checkbox"
                class="h-4 w-4 cursor-pointer rounded border border-white/20 bg-white/5 accent-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                :checked="allSelected"
                :indeterminate.prop="someSelected"
                :disabled="rows.length === 0"
                :aria-label="selectAllLabel"
                @change="toggleAll"
            />
            <span class="text-[10px] font-extrabold text-zinc-400" aria-hidden="true">
                {{ allSelected ? 'إلغاء تحديد الكل' : 'تحديد الكل' }}
            </span>
        </div>

        <ul
            class="grid grid-cols-2 items-start gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8"
            role="list"
        >
            <li
                v-for="row in rows"
                :key="row.id"
                class="flex min-w-0 flex-col gap-1.5 rounded-lg border bg-[var(--cockpit-surface)] p-2 transition"
                :class="[
                    isSelected(row)
                        ? 'border-emerald-500/50 ring-1 ring-emerald-500/25'
                        : 'border-white/10 hover:border-white/20',
                    rowClickable
                        ? 'cursor-pointer focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none'
                        : '',
                ]"
                :tabindex="rowClickable ? 0 : undefined"
                :data-card-id="row.id"
                @click="onCardClick($event, row)"
                @keydown="onCardKeydown($event, row)"
            >
                <div class="flex items-start gap-1.5">
                    <input
                        v-if="selectable"
                        type="checkbox"
                        class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border border-white/20 bg-white/5 accent-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                        :checked="isSelected(row)"
                        :aria-label="`تحديد الصف ${row.id}`"
                        @change="toggle(row)"
                    />

                    <ThumbnailCell
                        v-if="card.thumbnail && titleOf(row)"
                        :row="asCellRow(row)"
                        :column="titleColumn"
                        :value="titleOf(row)"
                        :label-field="card.titleField"
                        compact
                    />

                    <div class="min-w-0 flex-1">
                        <h3
                            v-if="titleOf(row)"
                            class="truncate text-xs leading-5 font-black text-white"
                            :title="titleOf(row)"
                            dir="auto"
                        >
                            {{ titleOf(row) }}
                        </h3>
                    </div>
                </div>

                <dl
                    v-if="metaItems(row).length > 0"
                    class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px] leading-3.5"
                >
                    <div
                        v-for="item in metaItems(row)"
                        :key="item.field"
                        class="flex min-w-0 max-w-full items-baseline gap-1"
                    >
                        <dt class="shrink-0 font-bold text-zinc-500" :title="item.label">
                            <template v-if="item.icon">
                                <span aria-hidden="true">{{ item.icon }}</span>
                                <span class="sr-only">{{ item.label }}</span>
                            </template>
                            <template v-else>{{ item.label }}</template>
                        </dt>
                        <dd
                            class="min-w-0 truncate font-extrabold text-zinc-300"
                            :class="item.mono ? 'font-mono text-[9px]' : ''"
                            :title="item.value"
                            dir="auto"
                        >
                            {{ item.value }}
                        </dd>
                    </div>
                </dl>

                <p v-if="descriptionOf(row)" class="line-clamp-1 text-[10px] leading-3.5 text-zinc-400" dir="auto">
                    {{ descriptionOf(row) }}
                </p>

                <div
                    class="flex flex-nowrap items-center gap-1 overflow-hidden border-t border-white/5 pt-1.5 empty:hidden"
                    data-card-footer
                >
                    <StatusBadge
                        v-if="statusOf(row)"
                        :row="asCellRow(row)"
                        :column="statusColumn"
                        :value="statusOf(row)"
                        compact
                    />
                    <span
                        v-if="badgeOf(row)"
                        class="inline-flex min-w-0 max-w-full items-center rounded-full border border-emerald-500/20 bg-emerald-500/10 px-1 py-0 text-[9px] font-extrabold text-emerald-300"
                        dir="auto"
                    >
                        <span class="truncate">{{ badgeOf(row) }}</span>
                    </span>
                    <ActionsMenu
                        :row="asCellRow(row)"
                        :column="actionsColumn"
                        :value="null"
                        :row-actions="menuRowActions"
                        hide-when-empty
                        icon-only
                        @action="onCardAction(row, $event)"
                    />
                </div>
            </li>
        </ul>
    </div>
</template>
