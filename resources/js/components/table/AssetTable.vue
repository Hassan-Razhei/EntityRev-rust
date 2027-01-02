<script setup lang="ts" generic="T extends { id: string }">
// ─── Asset table orchestrator ──────────────────────────────────────────────
// One generic table for every cockpit asset: it resolves the rows and the
// pagination metadata from the Inertia asset prop, keeps the query string in
// sync through `useTableQuery` and wires the shared table primitives
// (toolbar, filters, column picker, bulk actions, pager) around `DataTable`.

import { Link, router, usePage } from '@inertiajs/vue3';
import { computed, provide, ref, useSlots, watch, type Slot } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import {
    metaOf,
    rowsOf,
    type AssetPage,
    type AssetStatuses,
    type CockpitFilters,
    type CockpitStats,
    type PageMeta,
    type StatusMeta,
} from '../../composables/useAdminCockpit';
import {
    internalHref,
    statusMetaKey,
    type AssetTableConfig,
    type BulkAction,
    type CardConfig,
    type ClientFilterConfig,
    type ColumnDef,
    type SortState,
    type TableViewMode,
} from '../../composables/tableContracts';
import { useTableQuery } from '../../composables/useTableQuery';
import AssetCards from './AssetCards.vue';
import AttachTaxonomyModal from './AttachTaxonomyModal.vue';
import BulkActions from './BulkActions.vue';
import ColumnPicker from './ColumnPicker.vue';
import DataTable from './DataTable.vue';
import FilterSelect from './FilterSelect.vue';
import SortSelect from './SortSelect.vue';
import StatusFilter from './StatusFilter.vue';
import TablePagination from './TablePagination.vue';
import TableToolbar from './TableToolbar.vue';
import {
    DEFAULT_LOCAL_PER_PAGE,
    defaultLocalSearchText,
    filterLocalRows,
    filterLocalRowsByFields,
    paginateLocalRows,
    sortLocalRows,
    type ActiveLocalFilter,
} from './tableLocalRows';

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

const rowClickable = computed<boolean>(
    () => props.config.rowClickable === true && typeof props.config.rowHref === 'function',
);

function onRowClick(row: T): void {
    if (!rowClickable.value) return;

    const href = internalHref(props.config.rowHref?.(row));
    if (href) router.visit(href);
}

const statusOptions = computed<string[]>(() => props.assetStatuses[props.config.key as keyof AssetStatuses] ?? []);

// ─── Client-side search, filters, sort and pagination (static lists) ───────

const isStatic = computed<boolean>(() => props.config.static === true);
const isClientSearch = computed<boolean>(() => isStatic.value && props.config.clientSearch === true);

function initialLocalFilters(config: AssetTableConfig<T>): Record<string, string | null> {
    const initial: Record<string, string | null> = {};

    for (const filter of config.clientFilters ?? []) {
        initial[filter.key] = filter.default ?? null;
    }

    return initial;
}

function clearedLocalFilters(config: AssetTableConfig<T>): Record<string, string | null> {
    const cleared: Record<string, string | null> = {};

    for (const filter of config.clientFilters ?? []) {
        cleared[filter.key] = null;
    }

    return cleared;
}

function isEmptyFilterValue(value: unknown): boolean {
    if (value === null || value === undefined) return true;
    if (typeof value === 'string') return value.trim().length === 0;
    if (typeof value === 'number') return Number.isNaN(value);
    return false;
}

const localSearch = ref('');
const localPage = ref(1);
const localPerPage = ref(DEFAULT_LOCAL_PER_PAGE);
const localFilters = ref<Record<string, string | null>>(initialLocalFilters(props.config));
const localSort = ref<{ field: string | null; direction: 'asc' | 'desc' | null }>({
    field: null,
    direction: null,
});

/** The text a client search matches against: the caller's projection or the row's own string/number values. */
function searchableText(row: T): string {
    if (props.config.searchText) return props.config.searchText(row);

    return defaultLocalSearchText(row);
}

const searchedRows = computed<T[]>(() => {
    if (!isClientSearch.value) return rows.value;

    return filterLocalRows(rows.value, localSearch.value, searchableText);
});

interface LocalFilterSelect {
    filter: ClientFilterConfig<T>;
    options: { value: string; label: string }[];
}

const clientFilterSelects = computed<LocalFilterSelect[]>(() =>
    (props.config.clientFilters ?? []).map((filter) => {
        const rowsByValue = new Map<string, T>();

        for (const row of rows.value) {
            const raw = (row as unknown as Record<string, unknown>)[filter.field];
            if (isEmptyFilterValue(raw)) continue;

            const value = String(raw);
            if (!rowsByValue.has(value)) rowsByValue.set(value, row);
        }

        const options = [...rowsByValue.entries()]
            .map(([value, row]) => ({
                value,
                label: filter.labelFor ? filter.labelFor(value, row) : value,
            }))
            .sort(
                (left, right) => left.label.localeCompare(right.label, 'ar') || left.value.localeCompare(right.value),
            );

        return { filter, options };
    }),
);

const filteredRows = computed<T[]>(() => {
    if (!isStatic.value) return searchedRows.value;

    const activeFilters: ActiveLocalFilter[] = (props.config.clientFilters ?? []).map((filter) => ({
        field: filter.field,
        value: localFilters.value[filter.key] ?? null,
    }));

    return filterLocalRowsByFields(searchedRows.value, activeFilters);
});

const sortedRows = computed<T[]>(() => {
    if (!isStatic.value) return filteredRows.value;

    const { field, direction } = localSort.value;
    if (!field || !direction) return filteredRows.value;

    return sortLocalRows(filteredRows.value, { field, direction });
});

const localPageState = computed(() => paginateLocalRows(sortedRows.value, localPage.value, localPerPage.value));

const displayedRows = computed<T[]>(() => (isStatic.value ? localPageState.value.rows : rows.value));

const displayedMeta = computed<PageMeta>(() => (isStatic.value ? localPageState.value.meta : meta.value));

// Filtering or replacing the rows can shrink the list below the open page.
watch(
    () => (isStatic.value ? localPageState.value.meta.last_page : 1),
    (lastPage) => {
        if (localPage.value > lastPage) localPage.value = lastPage;
    },
);

// ─── Local UI state ────────────────────────────────────────────────────────

const selectedIds = ref<string[]>([]);
const attachRow = ref<T | null>(null);
const viewMode = ref<TableViewMode>('table');

const cardsAvailable = computed<boolean>(() => Boolean(props.config.cards));
const activeViewMode = computed<TableViewMode>(() =>
    viewMode.value === 'cards' && cardsAvailable.value ? 'cards' : 'table',
);
const activeCards = computed<CardConfig<T> | null>(() =>
    activeViewMode.value === 'cards' ? (props.config.cards ?? null) : null,
);

function onViewMode(mode: TableViewMode): void {
    viewMode.value = mode;
}

// Removing the card descriptor (or switching assets) never leaves the table
// stuck in a mode the current config cannot render.
watch(
    () => props.config.cards,
    (cards) => {
        if (!cards) viewMode.value = 'table';
    },
);

// A new page, filter or local search means a new id set: stale selections never survive it.
watch(
    () => displayedRows.value.map((row) => row.id).join('\n'),
    () => {
        selectedIds.value = [];
    },
);

const COLUMN_STORAGE_PREFIX = 'adminCockpitColumns.';

function defaultVisibleKeys(columns: ColumnDef<T>[]): string[] {
    return columns.filter((column) => column.required === true || column.visible !== false).map((column) => column.key);
}

function columnStorageKey(assetKey: string): string {
    return `${COLUMN_STORAGE_PREFIX}${assetKey}`;
}

function normalizeVisibleKeys(columns: ColumnDef<T>[], keys: readonly string[]): string[] {
    const selected = new Set(keys);

    return columns.filter((column) => column.required === true || selected.has(column.key)).map((column) => column.key);
}

function storedVisibleKeys(assetKey: string): string[] | null {
    if (typeof localStorage === 'undefined') return null;

    try {
        const raw = localStorage.getItem(columnStorageKey(assetKey));
        if (!raw) return null;

        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed) || !parsed.every((key) => typeof key === 'string')) return null;

        return parsed;
    } catch {
        return null;
    }
}

function initialVisibleKeys(config: AssetTableConfig<T>): string[] {
    const stored = storedVisibleKeys(config.key);
    if (!stored) return defaultVisibleKeys(config.columns);

    const existing = new Set(config.columns.map((column) => column.key));
    const known = stored.filter((key) => existing.has(key));
    if (stored.length > 0 && known.length === 0) return defaultVisibleKeys(config.columns);

    return normalizeVisibleKeys(config.columns, known);
}

function onVisibleColumns(keys: string[]): void {
    const normalized = normalizeVisibleKeys(props.config.columns, keys);
    visibleKeys.value = normalized;

    if (typeof localStorage === 'undefined') return;

    try {
        localStorage.setItem(columnStorageKey(props.config.key), JSON.stringify(normalized));
    } catch {
        // Storage can be unavailable or full in private browsing; keep the in-memory selection.
    }
}

const visibleKeys = ref<string[]>(initialVisibleKeys(props.config));

// Switching to another asset re-seeds the picker and every piece of local table state.
watch(
    () => props.config.key,
    () => {
        visibleKeys.value = initialVisibleKeys(props.config);
        localSearch.value = '';
        localFilters.value = initialLocalFilters(props.config);
        localPage.value = 1;
        localPerPage.value = DEFAULT_LOCAL_PER_PAGE;
        localSort.value = { field: null, direction: null };
        selectedIds.value = [];
        attachRow.value = null;
        viewMode.value = 'table';
    },
);

const displayedColumns = computed<ColumnDef<T>[]>(() =>
    props.config.columns.map((column) => {
        const rowActionProps =
            column.cell === 'actions' ? { rowActions: props.config.rowActions ?? [], iconOnly: true } : undefined;

        return {
            ...column,
            sortKey: isStatic.value ? column.sortField : column.sortKey,
            visible: column.required === true || visibleKeys.value.includes(column.key),
            cellProps: rowActionProps ? { ...column.cellProps, ...rowActionProps } : column.cellProps,
        };
    }),
);

const activeFilters = computed<boolean>(() =>
    Boolean(props.filters.status || props.filters.search || props.filters.sort || props.filters.category),
);

const clientSearchActive = computed<boolean>(() => isClientSearch.value && localSearch.value.trim().length > 0);

const activeLocalFilter = computed<boolean>(() =>
    (props.config.clientFilters ?? []).some((filter) => {
        const value = localFilters.value[filter.key];

        return typeof value === 'string' && value.trim().length > 0;
    }),
);

const localSortActive = computed<boolean>(() => localSort.value.field !== null && localSort.value.direction !== null);

const localFiltersActive = computed<boolean>(
    () => clientSearchActive.value || activeLocalFilter.value || localSortActive.value,
);

const visibleActiveFilters = computed<boolean>(() => (isStatic.value ? localFiltersActive.value : activeFilters.value));

const currentSort = computed<SortState>(() =>
    isStatic.value
        ? { key: localSort.value.field, direction: localSort.value.direction }
        : { key: props.filters.sort, direction: props.filters.direction },
);

const sortSelectState = computed<{ sort: string | null; direction: 'asc' | 'desc' | null }>(() => {
    if (!isStatic.value) return { sort: props.filters.sort, direction: props.filters.direction };

    const { field, direction } = localSort.value;
    if (!field || !direction) return { sort: null, direction: null };

    const option = (props.config.sortOptions ?? []).find(
        (candidate) => candidate.field === field && candidate.direction === direction,
    );

    return option ? { sort: option.sort, direction: option.direction } : { sort: null, direction: null };
});

// ─── Query string navigation ───────────────────────────────────────────────

function onSearch(term: string): void {
    if (isStatic.value) {
        if (isClientSearch.value) localSearch.value = term;
        localPage.value = 1;
        return;
    }

    const value = term.trim();
    navigate({ search: value || null });
}

function onClear(): void {
    if (isStatic.value) {
        localSearch.value = '';
        localFilters.value = clearedLocalFilters(props.config);
        localSort.value = { field: null, direction: null };
        localPage.value = 1;
        return;
    }

    clearFilters();
}

function onLocalFilter(key: string, value: string | null): void {
    if (!isStatic.value) return;

    localFilters.value = { ...localFilters.value, [key]: value };
    localPage.value = 1;
}

function onStatus(status: string | null): void {
    if (isStatic.value) return;

    navigate({ status });
}

function onCategory(category: string | null): void {
    if (isStatic.value) return;

    navigate({ category });
}

function onSort(sort: string | null, direction: 'asc' | 'desc' | null): void {
    if (isStatic.value) {
        if (!sort || !direction) {
            localSort.value = { field: null, direction: null };
            localPage.value = 1;
            return;
        }

        const option = (props.config.sortOptions ?? []).find(
            (candidate) => candidate.sort === sort && candidate.direction === direction,
        );

        localSort.value = option?.field
            ? { field: option.field, direction: option.direction }
            : { field: null, direction: null };
        localPage.value = 1;
        return;
    }

    navigate({ sort, direction });
}

function onColumnSort(state: SortState): void {
    if (isStatic.value) {
        localSort.value = { field: state.key, direction: state.direction };
        localPage.value = 1;
        return;
    }

    navigate({ sort: state.key, direction: state.direction });
}

function onPerPage(perPage: number): void {
    if (isStatic.value) {
        localPerPage.value = Number.isFinite(perPage) && perPage > 0 ? Math.floor(perPage) : DEFAULT_LOCAL_PER_PAGE;
        localPage.value = 1;
        return;
    }

    navigate({ per_page: perPage });
}

function onPage(pageNumber: number): void {
    if (isStatic.value) {
        const requested = Number.isFinite(pageNumber) ? Math.floor(pageNumber) : 1;
        localPage.value = Math.min(Math.max(1, requested), localPageState.value.meta.last_page);
        return;
    }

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

async function onBulkExecute(action: BulkAction<T>): Promise<void> {
    const selected = selectedRows.value;
    if (selected.length === 0) return;

    const confirmed = await confirmAction({
        title: action.danger ? 'تأكيد الحذف' : 'تأكيد الإجراء',
        message: confirmationFor(action, selected),
        confirmLabel: action.danger ? 'حذف' : 'تأكيد',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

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
        <header class="relative rounded-3xl border border-emerald-500/20 bg-[var(--cockpit-surface)]">
            <div class="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl" aria-hidden="true">
                <div class="absolute -left-24 -top-28 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
            </div>

            <div class="relative flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:gap-4 lg:px-6 lg:py-4">
                <div class="flex min-w-0 items-start gap-3 lg:max-w-[42%] lg:flex-none">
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

                <div class="min-w-0 flex-1 border-t border-white/5 pt-4 lg:border-t-0 lg:pt-0">
                    <TableToolbar
                        :key="config.key"
                        embedded
                        :search="isClientSearch ? localSearch : (filters.search ?? '')"
                        :per-page="isStatic ? localPerPage : filters.per_page"
                        :show-search="!isStatic || isClientSearch"
                        :show-per-page="true"
                        :placeholder="config.searchPlaceholder"
                        :active-filters="visibleActiveFilters"
                        :cards-available="cardsAvailable"
                        :view-mode="activeViewMode"
                        @search="onSearch"
                        @update:per-page="onPerPage"
                        @update:view-mode="onViewMode"
                        @clear="onClear"
                    >
                        <template #toolbar-actions>
                            <span
                                class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-extrabold text-zinc-300"
                            >
                                {{ displayedMeta.total.toLocaleString() }} سجلاً
                            </span>
                            <Link
                                v-if="config.createUrl"
                                :href="config.createUrl"
                                class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-black text-emerald-300 transition hover:bg-emerald-500/20 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                            >
                                + {{ config.createLabel ?? 'إضافة جديد' }}
                            </Link>
                        </template>

                        <div class="flex min-w-0 flex-wrap items-center gap-2 lg:flex-nowrap">
                            <template v-if="isStatic">
                                <div
                                    v-if="clientFilterSelects.length > 0"
                                    class="flex min-w-0 w-full items-center gap-2 overflow-x-auto pb-0.5 lg:w-auto lg:flex-1"
                                >
                                    <FilterSelect
                                        v-for="select in clientFilterSelects"
                                        :key="select.filter.key"
                                        :label="select.filter.label"
                                        :model-value="localFilters[select.filter.key] ?? null"
                                        :options="select.options"
                                        :placeholder="select.filter.placeholder"
                                        @update:model-value="onLocalFilter(select.filter.key, $event)"
                                    />
                                </div>
                            </template>

                            <template v-else>
                                <div
                                    v-if="statusOptions.length > 0"
                                    class="min-w-0 w-full overflow-x-auto pb-0.5 lg:w-auto lg:flex-1"
                                >
                                    <StatusFilter
                                        :statuses="statusOptions"
                                        :model-value="filters.status"
                                        :status-meta="statusMeta"
                                        :stats="stats"
                                        :asset-key="config.key"
                                        :total="total"
                                        :wrap="false"
                                        @update:model-value="onStatus"
                                    />
                                </div>
                            </template>

                            <div class="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
                                <FilterSelect
                                    v-if="!isStatic && config.categoryOptions"
                                    label="التصنيف"
                                    :model-value="filters.category"
                                    :options="config.categoryOptions"
                                    placeholder="كل التصنيفات"
                                    @update:model-value="onCategory"
                                />

                                <SortSelect
                                    v-if="config.sortOptions"
                                    :options="config.sortOptions"
                                    :sort="sortSelectState.sort"
                                    :direction="sortSelectState.direction"
                                    @update:sort="onSort"
                                />

                                <ColumnPicker
                                    :columns="config.columns"
                                    :visible-keys="visibleKeys"
                                    @update:visible="onVisibleColumns"
                                />
                            </div>
                        </div>
                    </TableToolbar>
                </div>
            </div>
        </header>

        <BulkActions
            v-if="config.bulkActions?.length && selectedIds.length > 0"
            :selected-rows="selectedRows"
            :actions="filteredActions"
            @execute="onBulkExecute"
            @clear="selectedIds = []"
        />

        <AssetCards
            v-if="activeCards"
            v-model:selected-ids="selectedIds"
            :rows="displayedRows"
            :card="activeCards"
            :selectable="Boolean(config.bulkActions?.length)"
            :row-actions="config.rowActions"
            :row-clickable="rowClickable"
            :empty-title="config.emptyTitle"
            :empty-description="config.emptyDescription"
            @row-action="onRowAction"
            @row-click="onRowClick"
        >
            <template #actions>
                <button
                    v-if="visibleActiveFilters"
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
        </AssetCards>

        <DataTable
            v-else
            v-model:selected-ids="selectedIds"
            :rows="displayedRows"
            :columns="displayedColumns"
            :selectable="Boolean(config.bulkActions?.length)"
            :sort="currentSort"
            :empty-title="config.emptyTitle"
            :empty-description="config.emptyDescription"
            :row-clickable="rowClickable"
            @sort="onColumnSort"
            @row-action="onRowAction"
            @row-click="onRowClick"
        >
            <template v-for="(_, name) in cellSlots" :key="name" #[name]="slotProps">
                <slot :name="name" v-bind="slotProps" />
            </template>

            <template #actions>
                <button
                    v-if="visibleActiveFilters"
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

        <TablePagination :meta="displayedMeta" @update:page="onPage" />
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
