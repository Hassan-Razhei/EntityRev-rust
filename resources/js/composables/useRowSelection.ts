import { computed, type ComputedRef, type Ref } from 'vue';

// ─── Row selection ─────────────────────────────────────────────────────────
// Pure checkbox state for a table: no Inertia, no router, no confirm dialogs,
// so it stays testable and reusable outside a page.

/** The rendered rows plus the controlled selection state. */
export interface RowSelectionOptions<T extends { id: string }> {
    /** Rows of the current page. */
    rows: Ref<T[]>;
    /** Read the selected ids (usually the `v-model:selected-ids` prop). */
    getSelectedIds: () => readonly string[];
    /** Write the selected ids back to the owner. */
    setSelectedIds: (ids: string[]) => void;
}

export interface RowSelection<T extends { id: string }> {
    /** The selected ids as a set, for O(1) membership checks. */
    selectedSet: ComputedRef<Set<string>>;
    /** The selected rows that are still on the current page. */
    selectedRows: ComputedRef<T[]>;
    /** Every row on the page is selected (false for an empty page). */
    allSelected: ComputedRef<boolean>;
    /** Some (but not all) rows are selected; drives the indeterminate state. */
    someSelected: ComputedRef<boolean>;
    isSelected: (row: T) => boolean;
    toggle: (row: T) => void;
    toggleAll: () => void;
}

export function useRowSelection<T extends { id: string }>(options: RowSelectionOptions<T>): RowSelection<T> {
    const { rows, getSelectedIds, setSelectedIds } = options;

    const selectedSet = computed<Set<string>>(() => new Set(getSelectedIds()));

    const selectedRows = computed<T[]>(() => rows.value.filter((row) => selectedSet.value.has(row.id)));

    const allSelected = computed<boolean>(
        () => rows.value.length > 0 && rows.value.every((row) => selectedSet.value.has(row.id)),
    );

    const someSelected = computed<boolean>(
        () => !allSelected.value && rows.value.some((row) => selectedSet.value.has(row.id)),
    );

    function isSelected(row: T): boolean {
        return selectedSet.value.has(row.id);
    }

    function toggle(row: T): void {
        const next = new Set(selectedSet.value);

        if (next.has(row.id)) next.delete(row.id);
        else next.add(row.id);

        setSelectedIds([...next]);
    }

    /** Select the page, or deselect just its rows and keep off-page ids intact. */
    function toggleAll(): void {
        const pageIds = rows.value.map((row) => row.id);
        const current = getSelectedIds();

        if (allSelected.value) {
            const page = new Set(pageIds);
            setSelectedIds(current.filter((id) => !page.has(id)));
            return;
        }

        setSelectedIds([...new Set([...current, ...pageIds])]);
    }

    return { selectedSet, selectedRows, allSelected, someSelected, isSelected, toggle, toggleAll };
}
