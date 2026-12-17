import type { Component } from 'vue';

import type { ColumnDef } from '../../composables/tableContracts';
import ActionsMenu from './cells/ActionsMenu.vue';
import DateCell from './cells/DateCell.vue';
import EmptyCell from './cells/EmptyCell.vue';
import EntityLink from './cells/EntityLink.vue';
import StatusBadge from './cells/StatusBadge.vue';
import ThumbnailCell from './cells/ThumbnailCell.vue';

// ─── Cell registry ─────────────────────────────────────────────────────────
// Column configs reference a reusable renderer by key (`ColumnDef.cell`)
// instead of importing one component per view. Shared cells register here once
// and DataTable resolves the key at render time.

/** Everything a registered cell receives from DataTable. */
export interface CellProps<T extends { id: string } = { id: string }> {
    /** The row being rendered. */
    row: T;
    /** The column definition that requested the cell. */
    column: ColumnDef<T>;
    /** `row[column.field]`, or `''` when the column has no field. */
    value: unknown;
}

/**
 * Loose row shape shared cells read by field name.
 *
 * Every cockpit row has an `id`; the remaining fields depend on the asset, so
 * cells address them dynamically (e.g. `row[hrefField]`).
 */
export interface CellRow {
    id: string;
    [field: string]: unknown;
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

/**
 * A registered cell renderer.
 *
 * A cell can emit `action` with a string payload to surface a row action:
 * DataTable re-emits it as `row-action` with `{ action, row }`.
 */
export type CellComponent = Component;

// Null prototype: inherited keys such as `constructor` or `toString` must
// never resolve to a fake cell component.
const cells: Record<string, CellComponent> = Object.create(null);

/** Register (or replace) the renderer behind a `ColumnDef.cell` key. */
export function registerCell(key: string, component: CellComponent): void {
    cells[key] = component;
}

/** Resolve a `ColumnDef.cell` key; unknown or missing keys fall back to plain text. */
export function getCell(key?: string): CellComponent | undefined {
    return key ? cells[key] : undefined;
}

registerCell('status', StatusBadge);
registerCell('entity-link', EntityLink);
registerCell('thumbnail', ThumbnailCell);
registerCell('date', DateCell);
registerCell('actions', ActionsMenu);
registerCell('empty', EmptyCell);

export { cells as cellRegistry };
