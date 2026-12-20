import type { InjectionKey } from 'vue';

import type { CockpitFilters, StatusMeta } from './useAdminCockpit';

// ─── Shared table contracts ─────────────────────────────────────────────────
// One typed vocabulary for the whole table system: the generic DataTable, the
// per-sector column configs, the toolbar controls and the bulk actions all
// speak these types. Backend-driven values are strings that match the Rust
// cockpit contract (src/actions/dashboard/cockpit.rs).

/** Where a cell's content sits inside its column. */
export type ColumnAlign = 'start' | 'center' | 'end';

/** Row height preset shared by the primitives, the table and the toolbar. */
export type TableDensity = 'comfortable' | 'compact';

/** Breakpoints a column can hide below on narrow screens. */
export type ColumnBreakpoint = 'sm' | 'md' | 'lg' | 'xl';

/**
 * One declarative column of a table.
 *
 * `key` is the stable identity: it names the `#cell-{key}` slot, the column
 * picker entry and the sort column when `sortKey` is missing.
 */
export interface ColumnDef<T> {
    /** Stable identity of the column (slot name: `cell-{key}`). */
    key: string;
    /** Header label shown to the user. */
    label: string;
    /** Registered cell renderer key (see `components/table/cellRegistry.ts`). */
    cell?: string;
    /** Row field read by the default text renderer (validated at the config site). */
    field?: string;
    /** Backend sort label, only when the backend whitelist contains it. */
    sortKey?: string;
    /** Static lists only: real row field sorted locally when the header is clicked. */
    sortField?: RowField<T>;
    /** First-click direction for header sorting (defaults to `'asc'`). */
    sortInitial?: 'asc' | 'desc';
    /** Horizontal alignment of header and cells. */
    align?: ColumnAlign;
    /** Render as a monospace, LTR value (serial numbers, slugs, ISBN). */
    mono?: boolean;
    /** Tailwind width classes for the column. */
    width?: string;
    /** Never hideable in the column picker. */
    required?: boolean;
    /** Visible by default (defaults to true). */
    visible?: boolean;
    /** Hide the column below a breakpoint. */
    hideBelow?: ColumnBreakpoint;
    /** Truncate long text, keeping the full value in `title`. */
    truncate?: boolean;
    /** Extra classes applied to every cell of the column. */
    class?: string;
    /** Static extra props forwarded to the registered cell (e.g. field names). */
    cellProps?: Record<string, unknown>;
}

/**
 * Every real field a row can expose. Distributing over unions keeps fields
 * that only exist on some row shapes (a version has no `status`, a book has
 * no `edition_number`) addressable without pretending every row has them.
 */
export type RowField<T> = T extends unknown ? keyof T & string : never;

/** One raw database column rendered from `row.db.<column>` with an Arabic label. */
export interface DbColumnSpec {
    column: string;
    label: string;
    mono?: boolean;
    align?: ColumnAlign;
    cell?: string;
    sortKey?: string;
    sortInitial?: 'asc' | 'desc';
    sortField?: string;
    width?: string;
}

export function dbColumns<T>(specs: readonly DbColumnSpec[]): ColumnDef<T>[] {
    return specs.map((spec) => ({
        key: spec.column,
        label: spec.label,
        field: `db.${spec.column}`,
        cell: spec.cell,
        mono:
            spec.mono ??
            /(^id$|_id$|^serial_number$|^slug$|_at$|^canonical_urn$|checksum_sha256|^path$)/.test(spec.column),
        align: spec.align,
        sortKey: spec.sortKey,
        sortInitial: spec.sortInitial,
        sortField: spec.sortField as RowField<T> | undefined,
        width: spec.width,
        truncate: true,
        class: 'max-w-64',
    }));
}

/** One labeled real row field shown in a card's meta list. */
export interface CardMetaField<T> {
    /** Real row field read for this entry. */
    field: RowField<T>;
    /** Short label shown above the value (also used as the icon's accessible name). */
    label: string;
    /** Optional icon replacing the visible label in the compact meta row. */
    icon?: string;
    /** Render as a monospace, LTR value (serials, slugs, ISBN). */
    mono?: boolean;
    /** Optional presentation override (percentages, boolean labels). */
    format?: (value: unknown, row: T) => string;
}

/**
 * Card view descriptor for one asset.
 *
 * Every field names a real row property; cards skip null/empty values instead
 * of substituting defaults. Cards stay optional so assets without a descriptor
 * keep the table-only toolbar.
 */
export interface CardConfig<T extends { id: string }> {
    /** Row field rendered as the card heading. */
    titleField: RowField<T>;
    /** Row field rendered through the metadata-aware status badge. */
    statusField?: RowField<T>;
    /** Row field rendered as a plain chip (e.g. an entity type or tag). */
    badgeField?: RowField<T>;
    /** Optional presentation override for the plain chip. */
    badgeFormat?: (value: unknown, row: T) => string;
    /** Row field rendered as the card description. */
    descriptionField?: RowField<T>;
    /** Show the existing title/cover thumbnail beside the heading. */
    thumbnail?: boolean;
    /** Ordered labeled fields rendered in the card's meta grid. */
    meta?: readonly CardMetaField<T>[];
}

/** View modes offered by the toolbar when an asset defines cards. */
export type TableViewMode = 'table' | 'cards';

/** The active sort: a backend label in server mode or a real row field in static mode. */
export interface SortState {
    /** Backend sort label (e.g. `الأحدث`) or, for static lists, the real row field. */
    key: string | null;
    direction: 'asc' | 'desc' | null;
}

/** One entry of a sort select: a sort label plus its direction. */
export interface SortOption {
    label: string;
    sort: string;
    direction: 'asc' | 'desc';
    /** Static lists only: the real row field sorted locally for this option. */
    field?: string;
}

/**
 * One static-list field filter rendered in the toolbar.
 *
 * `field` must be a real row property, and its select options are derived from
 * the distinct non-empty values of that field in the fetched rows.
 */
export interface ClientFilterConfig<T> {
    /** Stable key identifying this filter in the local state. */
    key: string;
    /** Visible label above the select. */
    label: string;
    /** Real row field matched exactly against the selected option value. */
    field: RowField<T>;
    /** Empty option text that clears the filter. */
    placeholder: string;
    /** Optional presentation override for an option value (e.g. role labels). */
    labelFor?: (value: string, row: T) => string;
    /** Optional initial selected value (defaults to no filter). */
    default?: string | null;
}

/**
 * Injection key for the cockpit status metadata.
 *
 * The orchestrator provides it once per page so status cells can color
 * themselves without threading the map through every column config.
 */
export const statusMetaKey: InjectionKey<StatusMeta> = Symbol('cockpit-status-meta');

/**
 * The list state the toolbar edits.
 *
 * It is the parsed query string in input-friendly shape: `search` is always a
 * string (the input value) while the URL readers keep it nullable.
 */
export interface FilterState {
    page: number;
    perPage: number;
    search: string;
    status: string | null;
    category: string | null;
    sort: string | null;
    direction: 'asc' | 'desc' | null;
}

/**
 * Accept only root-relative, same-origin paths.
 *
 * Rejects `//host` and `/\host` (the browser normalizes the latter to
 * `//host`), backslashes, absolute URLs and `javascript:` values.
 */
export function internalHref(value: unknown): string | null {
    if (typeof value !== 'string') return null;

    const href = value.trim();

    if (!href.startsWith('/') || href.startsWith('//') || href.startsWith('/\\') || href.includes('\\')) return null;

    return href;
}

/** Normalize the parsed cockpit query into the toolbar's filter state. */
export function filterStateFrom(filters: CockpitFilters): FilterState {
    return {
        page: filters.page,
        perPage: filters.per_page,
        search: filters.search ?? '',
        status: filters.status,
        category: filters.category,
        sort: filters.sort,
        direction: filters.direction,
    };
}

/** The content-entity kinds the attach endpoints accept. */
export type AttachEntityType = 'book' | 'manuscript' | 'audio' | 'video';

/** The taxonomy lists a content entity can be attached to. */
export type AttachTargetType = 'collection' | 'series';

/** One real destination offered by the attach modal. */
export interface AttachTargetOption {
    id: string;
    name: string;
}

/** Real destination options grouped by taxonomy kind. */
export interface AttachTargets {
    collections: AttachTargetOption[];
    series: AttachTargetOption[];
}

/**
 * One row-level action offered by the shared actions cell.
 *
 * `ability` mirrors the `auth.user.can` map so the UI never offers what the
 * server would refuse; `visible` can narrow the action to specific rows.
 */
export interface RowAction<T = { id: string }> {
    /** Stable action key emitted through `row-action` (e.g. `attach`). */
    key: string;
    /** Accessible label and button title. */
    label: string;
    /** Compact glyph rendered inside the action button. */
    icon?: string;
    /** Ability from `auth.user.can` required to render the action. */
    ability?: string;
    /** Optional per-row visibility predicate. */
    visible?: (row: T) => boolean;
}

/**
 * One bulk action offered above the table.
 *
 * An action is only rendered when `endpoint` is a route that actually exists;
 * `ability` mirrors the `auth.user.can` map so the UI never offers what the
 * server would refuse.
 */
export interface BulkAction<T> {
    key: string;
    label: string;
    /** Real route the selected ids are posted to. */
    endpoint: string;
    /** Ability from `auth.user.can` required to see the action. */
    ability?: string;
    /** Confirmation message built from the selected rows. */
    confirm?: (selected: T[]) => string;
    /** Style the action as destructive. */
    danger?: boolean;
}

/**
 * Everything one sector table needs to render itself.
 *
 * The orchestrator (`AssetTable`) reads it together with the asset page and
 * the cockpit metadata; config files under `pages/AdminDashboard/assets/`
 * declare one per asset.
 */
export interface AssetTableConfig<T extends { id: string }> {
    /** View key: drives the stats total and the per-asset status counts. */
    key: string;
    title: string;
    subtitle?: string;
    /** Header icon (emoji or short glyph). */
    icon?: string;
    createUrl?: string;
    createLabel?: string;
    /** Declarative columns; only real row fields. */
    columns: ColumnDef<T>[];
    /** Backend sort labels offered by this asset (its real whitelist). */
    sortOptions?: SortOption[];
    /** Static lists only: real-field filters rendered locally in the toolbar. */
    clientFilters?: readonly ClientFilterConfig<T>[];
    /** Real category rows for the category filter. */
    categoryOptions?: { value: string; label: string }[];
    searchPlaceholder?: string;
    /** Only actions whose route actually exists. */
    bulkActions?: BulkAction<T>[];
    /** Static server-truncated list: local pagination (and optional local search/sort) without URL navigation. */
    static?: boolean;
    /** Static lists only: filter the fetched rows locally from the toolbar search. */
    clientSearch?: boolean;
    /** Text a client search matches against (defaults to the row's string values). */
    searchText?: (row: T) => string;
    emptyTitle?: string;
    emptyDescription?: string;
    rowClickable?: boolean;
    /** Row actions rendered by the shared actions cell (ability-gated in the cell). */
    rowActions?: RowAction<T>[];
    /** Entity kind posted by the attach row action (`book`, `manuscript`, `audio`, `video`). */
    attachEntityType?: AttachEntityType;
    /** Real collection/series destinations offered by the attach modal. */
    attachTargets?: AttachTargets;
    /** Extra handler for custom cell actions. */
    onRowAction?: (action: string, row: T) => void;
    /** Optional cards view descriptor; assets without it keep the table only. */
    cards?: CardConfig<T>;
}
