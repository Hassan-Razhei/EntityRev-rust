// ─── Local table rows ──────────────────────────────────────────────────────
// Pure filter/sort/paginate helpers for static cockpit lists (`config.static`):
// rows arrive as one server-truncated array, so search, sorting and paging are
// all resolved locally without touching the URL.

export const DEFAULT_LOCAL_PER_PAGE = 25;

export interface LocalPageMeta {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
}

export interface LocalPage<T> {
    rows: T[];
    meta: LocalPageMeta;
}

export interface LocalSortSpec {
    field: string;
    direction: 'asc' | 'desc';
}

export interface ActiveLocalFilter {
    field: string;
    value: string | null | undefined;
}

/** The text a local search matches against: every string/number row value except ids and URLs. */
export function defaultLocalSearchText<T extends { id: string }>(row: T): string {
    const parts: string[] = [];

    for (const [key, value] of Object.entries(row as unknown as Record<string, unknown>)) {
        if (key === 'id' || key.endsWith('_url')) continue;
        if (typeof value === 'string' || typeof value === 'number') parts.push(String(value));
    }

    return parts.join(' ');
}

export function filterLocalRows<T extends { id: string }>(
    rows: readonly T[],
    term: string,
    searchText: (row: T) => string = defaultLocalSearchText,
): T[] {
    const needle = term.trim().toLowerCase();

    if (!needle) return [...rows];

    return rows.filter((row) => searchText(row).toLowerCase().includes(needle));
}

/** Keep rows whose value for every active field filter matches exactly (stable String form). */
export function filterLocalRowsByFields<T extends { id: string }>(
    rows: readonly T[],
    activeFilters: readonly ActiveLocalFilter[],
): T[] {
    const active = activeFilters.flatMap((filter) => {
        if (filter.value === null || filter.value === undefined) return [];

        const value = String(filter.value);
        if (value.trim().length === 0) return [];

        return [{ field: filter.field, value }];
    });

    if (active.length === 0) return [...rows];

    return rows.filter((row) =>
        active.every((filter) => {
            const value = readField(row, filter.field);
            if (value === null || value === undefined) return false;
            return String(value) === filter.value;
        }),
    );
}

function readField<T extends { id: string }>(row: T, field: string): unknown {
    return (row as unknown as Record<string, unknown>)[field];
}

function isEmptyValue(value: unknown): boolean {
    if (value === null || value === undefined) return true;
    if (typeof value === 'string') return value.trim().length === 0;
    if (typeof value === 'number') return Number.isNaN(value);
    return false;
}

function compareIds(left: { id: string }, right: { id: string }): number {
    if (left.id === right.id) return 0;
    return left.id < right.id ? -1 : 1;
}

function compareValues(left: unknown, right: unknown): number {
    if (typeof left === 'number' && typeof right === 'number') {
        if (left === right) return 0;
        return left < right ? -1 : 1;
    }

    return String(left).localeCompare(String(right), 'ar');
}

/** Sort a copy of the rows locally: Arabic text comparison, numeric fields numerically, empties last. */
export function sortLocalRows<T extends { id: string }>(
    rows: readonly T[],
    sort: LocalSortSpec | null | undefined,
): T[] {
    if (!sort || !sort.field) return [...rows];

    const direction = sort.direction === 'desc' ? -1 : 1;

    return [...rows].sort((left, right) => {
        const leftValue = readField(left, sort.field);
        const rightValue = readField(right, sort.field);
        const leftEmpty = isEmptyValue(leftValue);
        const rightEmpty = isEmptyValue(rightValue);

        if (leftEmpty || rightEmpty) {
            if (leftEmpty && rightEmpty) return compareIds(left, right);
            return leftEmpty ? 1 : -1;
        }

        const compared = compareValues(leftValue, rightValue);
        if (compared !== 0) return compared * direction;

        return compareIds(left, right);
    });
}

/** Slice the rows for one page and build the synthetic pagination metadata. */
export function paginateLocalRows<T>(rows: readonly T[], page: number, perPage: number): LocalPage<T> {
    const safePerPage = Number.isFinite(perPage) && perPage > 0 ? Math.floor(perPage) : DEFAULT_LOCAL_PER_PAGE;
    const total = rows.length;
    const lastPage = Math.max(1, Math.ceil(total / safePerPage));
    const requested = Number.isFinite(page) ? Math.floor(page) : 1;
    const currentPage = Math.min(Math.max(1, requested), lastPage);
    const start = (currentPage - 1) * safePerPage;
    const pageRows = rows.slice(start, start + safePerPage);

    return {
        rows: pageRows,
        meta: {
            total,
            per_page: safePerPage,
            current_page: currentPage,
            last_page: lastPage,
            from: total > 0 ? start + 1 : null,
            to: total > 0 ? start + pageRows.length : null,
        },
    };
}
