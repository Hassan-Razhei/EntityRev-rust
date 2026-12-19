<script setup lang="ts" generic="T extends { id: string }">
// ─── Asset table orchestrator ──────────────────────────────────────────────
// One generic table for every cockpit asset: it resolves the rows and the
// pagination metadata from the Inertia asset prop, keeps the query string in
// sync through `useTableQuery` and wires the shared table primitives
// (toolbar, filters, column picker, bulk actions, pager) around `DataTable`.

import { Link, router, usePage } from '@inertiajs/vue3';
import { computed, provide, ref, useSlots, watch, type Slot } from 'vue';

import {
    metaOf,
    rowsOf,
    type AssetPage,
    type AssetStatuses,
    type CockpitFilters,
    type CockpitStats,
    type StatusMeta,
} from '../../composables/useAdminCockpit';
import {
    statusMetaKey,
    type AssetTableConfig,
    type BulkAction,
    type ColumnDef,
    type SortState,
} from '../../composables/tableContracts';
import { useTableQuery } from '../../composables/useTableQuery';
import AttachTaxonomyModal from './AttachTaxonomyModal.vue';
import BulkActions from './BulkActions.vue';
import ColumnPicker from './ColumnPicker.vue';
import DataTable from './DataTable.vue';
import FilterSelect from './FilterSelect.vue';
import SortSelect from './SortSelect.vue';
import StatusFilter from './StatusFilter.vue';
import TablePagination from './TablePagination.vue';
import TableToolbar from './TableToolbar.vue';

interface TablePageProps {
    [key: string]: unknown;
    auth?: {
        user?: {
            can?: Record<string, boolean>;
        } | null;
    };
}

const props = withDefaults(
    defineProps<{
        config: AssetTableConfig<T>;
        asset: AssetPage<T> | T[] | null;
        filters: CockpitFilters;
        stats?: CockpitStats;
        statusMeta?: StatusMeta;
        assetStatuses?: AssetStatuses;
    }>(),
    {
        stats: () => ({}),
        statusMeta: () => ({}),
        assetStatuses: () => ({ books: [], manuscripts: [], audios: [], videos: [] }),
    },
);

const page = usePage<TablePageProps>();
const { navigate } = useTableQuery();

// Status cells read their label and color from this injection instead of
// receiving the whole metadata map through every column config.
provide(statusMetaKey, props.statusMeta);

// Cell slots (`#cell-{key}`) are forwarded to DataTable so a view can
// customize one column's cell without registering a global renderer. The
// `actions` slot is not forwarded: it belongs to DataTable's empty state.
const slots = useSlots();

const cellSlots = computed<Record<string, Slot>>(() => {
    const forwarded: Record<string, Slot> = {};

    for (const [name, slot] of Object.entries(slots)) {
        if (name.startsWith('cell-') && slot) forwarded[name] = slot;
    }

    return forwarded;
});

// ─── Data ──────────────────────────────────────────────────────────────────

const rows = computed<T[]>(() => rowsOf(props.asset));
const meta = computed(() => metaOf(props.asset));
const total = computed<number>(() => props.stats[props.config.key] ?? meta.value.total);

const statusOptions = computed<string[]>(() => props.assetStatuses[props.config.key as keyof AssetStatuses] ?? []);

// ─── Client-side search (static lists) ─────────────────────────────────────

const isClientSearch = computed<boolean>(() => props.config.static === true && props.config.clientSearch === true);

const localSearch = ref('');

/** The text a client search matches against: the caller's projection or the row's own string/number values. */
function searchableText(row: T): string {
    if (props.config.searchText) return props.config.searchText(row);

    const parts: string[] = [];

    for (const key of Object.keys(row)) {
        if (key === 'id' || key.endsWith('_url')) continue;

        const value: unknown = row[key as keyof T];
        if (typeof value === 'string' || typeof value === 'number') parts.push(String(value));
    }

    return parts.join(' ');
}

const displayedRows = computed<T[]>(() => {
    if (!isClientSearch.value) return rows.value;

    const term = localSearch.value.trim().toLowerCase();
    if (!term) return rows.value;

    return rows.value.filter((row) => searchableText(row).toLowerCase().includes(term));
});

// ─── Local UI state ────────────────────────────────────────────────────────

const selectedIds = ref<string[]>([]);
const attachRow = ref<T | null>(null);

// A new page, filter or local search means a new id set: stale selections never survive it.
watch(
    () => displayedRows.value.map((row) => row.id).join('\n'),
    () => {
        selectedIds.value = [];
    },
);

function defaultVisibleKeys(columns: ColumnDef<T>[]): string[] {
    return columns.filter((column) => column.required === true || column.visible !== false).map((column) => column.key);
}

const visibleKeys = ref<string[]>(defaultVisibleKeys(props.config.columns));

// Switching to another asset re-seeds the picker and the local search.
watch(
    () => props.config.key,
    () => {
        visibleKeys.value = defaultVisibleKeys(props.config.columns);
        localSearch.value = '';
        selectedIds.value = [];
        attachRow.value = null;
    },
);

const displayedColumns = computed<ColumnDef<T>[]>(() =>
    props.config.columns.map((column) => {
        const rowActionProps =
            column.cell === 'actions' && props.config.rowActions?.length
                ? { rowActions: props.config.rowActions }
                : undefined;

        return {
            ...column,
            visible: column.required === true || visibleKeys.value.includes(column.key),
            cellProps: rowActionProps ? { ...column.cellProps, ...rowActionProps } : column.cellProps,
        };
    }),
);

const activeFilters = computed<boolean>(() =>
    Boolean(props.filters.status || props.filters.search || props.filters.sort || props.filters.category),
);

const clientSearchActive = computed<boolean>(() => isClientSearch.value && localSearch.value.trim().length > 0);

// ─── Query string navigation ───────────────────────────────────────────────

function onSearch(term: string): void {
    if (isClientSearch.value) {
        localSearch.value = term;
        return;
    }

    const value = term.trim();
    navigate({ search: value || null });
}

function onClear(): void {
    if (isClientSearch.value) {
        localSearch.value = '';
        return;
    }

    clearFilters();
}

function onStatus(status: string | null): void {
    navigate({ status });
}

function onCategory(category: string | null): void {
    navigate({ category });
}

function onSort(sort: string | null, direction: 'asc' | 'desc' | null): void {
    navigate({ sort, direction });
}

function onColumnSort(state: SortState): void {
    navigate({ sort: state.key, direction: state.direction });
}

function onPerPage(perPage: number): void {
    navigate({ per_page: perPage });
}

function onPage(pageNumber: number): void {
    navigate({ page: pageNumber });
}

function clearFilters(): void {
    navigate({ status: null, search: null, sort: null, direction: null, category: null, page: 1 });
}

// ─── Bulk actions ─────────────────────────────────────────────────────────

const can = computed<Record<string, boolean>>(() => page.props.auth?.user?.can ?? {});

const filteredActions = computed<BulkAction<T>[]>(() =>
    (props.config.bulkActions ?? []).filter((action) => !action.ability || can.value[action.ability] === true),
);

const selectedRows = computed<T[]>(() => {
    const selected = new Set(selectedIds.value);

    return displayedRows.value.filter((row) => selected.has(row.id));
});

function confirmationFor(action: BulkAction<T>, selected: T[]): string {
    if (action.confirm) return action.confirm(selected);

    return `هل تريد تنفيذ «${action.label}» على ${selected.length.toLocaleString()} عنصر محدد؟`;
}

function onBulkExecute(action: BulkAction<T>): void {
    const selected = selectedRows.value;
    if (selected.length === 0) return;
    if (!window.confirm(confirmationFor(action, selected))) return;

    const options = {
        preserveScroll: true,
        onSuccess: () => {
            selectedIds.value = [];
        },
    };

    router.post(action.endpoint, { ids: selectedIds.value }, options);
}

// ─── Attach modal ──────────────────────────────────────────────────────────

const attachModal = computed(() => {
    const row = attachRow.value;
    const entityType = props.config.attachEntityType;
    if (!row || !entityType) return null;

    return {
        row,
        entityType,
        collections: props.config.attachTargets?.collections ?? [],
        series: props.config.attachTargets?.series ?? [],
    };
});

function onRowAction(payload: { action: string; row: T }): void {
    if (payload.action === 'attach' && props.config.attachEntityType) {
        attachRow.value = payload.row;
    }

    props.config.onRowAction?.(payload.action, payload.row);
}

function reloadAfterAttach(): void {
    router.reload();
}
</script>

<template>
    <section class="space-y-5">
        <header
            class="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-[var(--cockpit-surface)] p-6 sm:p-7"
        >
            <div
                class="pointer-events-none absolute -left-24 -top-28 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl"
                aria-hidden="true"
            />

            <div class="relative flex flex-wrap items-start justify-between gap-4">
                <div class="flex min-w-0 items-start gap-3">
                    <span
                        v-if="config.icon"
                        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-lg"
                        aria-hidden="true"
                    >
                        {{ config.icon }}
                    </span>
                    <div class="min-w-0">
                        <h2 class="text-2xl font-black text-white sm:text-3xl">{{ config.title }}</h2>
                        <p v-if="config.subtitle" class="mt-1 max-w-2xl text-sm leading-relaxed text-zinc-400">
                            {{ config.subtitle }}
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <span
                        class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-extrabold text-zinc-300"
                    >
                        {{ total.toLocaleString() }} سجلاً
                    </span>
                    <Link
                        v-if="config.createUrl"
                        :href="config.createUrl"
                        class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-black text-emerald-300 transition hover:bg-emerald-500/20 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                    >
                        + {{ config.createLabel ?? 'إضافة جديد' }}
                    </Link>
                </div>
            </div>
        </header>

        <TableToolbar
            v-if="!config.static || isClientSearch"
            :search="isClientSearch ? localSearch : (filters.search ?? '')"
            :per-page="filters.per_page"
            :show-per-page="!isClientSearch"
            :placeholder="config.searchPlaceholder"
            :active-filters="isClientSearch ? clientSearchActive : activeFilters"
            @search="onSearch"
            @update:per-page="onPerPage"
            @clear="onClear"
        >
            <template v-if="!isClientSearch">
                <StatusFilter
                    v-if="statusOptions.length > 0"
                    :statuses="statusOptions"
                    :model-value="filters.status"
                    :status-meta="statusMeta"
                    :stats="stats"
                    :asset-key="config.key"
                    :total="total"
                    @update:model-value="onStatus"
                />

                <FilterSelect
                    v-if="config.categoryOptions"
                    label="التصنيف"
                    :model-value="filters.category"
                    :options="config.categoryOptions"
                    placeholder="كل التصنيفات"
                    @update:model-value="onCategory"
                />

                <SortSelect
                    v-if="config.sortOptions"
                    :options="config.sortOptions"
                    :sort="filters.sort"
                    :direction="filters.direction"
                    @update:sort="onSort"
                />
            </template>

            <ColumnPicker
                :columns="config.columns"
                :visible-keys="visibleKeys"
                @update:visible="visibleKeys = $event"
            />
        </TableToolbar>

        <BulkActions
            v-if="config.bulkActions?.length && selectedIds.length > 0"
            :selected-rows="selectedRows"
            :actions="filteredActions"
            @execute="onBulkExecute"
            @clear="selectedIds = []"
        />

        <DataTable
            v-model:selected-ids="selectedIds"
            :rows="displayedRows"
            :columns="displayedColumns"
            :selectable="Boolean(config.bulkActions?.length)"
            :sort="{ key: filters.sort, direction: filters.direction }"
            :empty-title="config.emptyTitle"
            :empty-description="config.emptyDescription"
            :row-clickable="config.rowClickable"
            @sort="onColumnSort"
            @row-action="onRowAction"
        >
            <template v-for="(_, name) in cellSlots" :key="name" #[name]="slotProps">
                <slot :name="name" v-bind="slotProps" />
            </template>

            <template #actions>
                <button
                    v-if="activeFilters || clientSearchActive"
                    type="button"
                    class="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-zinc-300 transition hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                    @click="onClear"
                >
                    مسح الفلاتر
                </button>
                <Link
                    v-if="config.createUrl"
                    :href="config.createUrl"
                    class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-black text-emerald-300 transition hover:bg-emerald-500/20 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                >
                    + {{ config.createLabel ?? 'إضافة جديد' }}
                </Link>
            </template>
        </DataTable>

        <TablePagination v-if="!config.static" :meta="meta" @update:page="onPage" />
    </section>

    <AttachTaxonomyModal
        v-if="attachModal"
        :open="true"
        :row="attachModal.row"
        :entity-type="attachModal.entityType"
        :collections="attachModal.collections"
        :series="attachModal.series"
        @close="attachRow = null"
        @attached="reloadAfterAttach"
    />
</template>
