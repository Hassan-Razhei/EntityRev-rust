import { ref } from 'vue';
import { describe, expect, it, vi } from 'vite-plus/test';

import { useRowSelection } from '../useRowSelection';

type Row = { id: string };

const makeSelection = (initialRows: Row[], initialSelected: string[] = []) => {
    const rows = ref(initialRows);
    const selected = ref(initialSelected);
    const setSelectedIds = vi.fn((ids: string[]) => {
        selected.value = ids;
    });
    const selection = useRowSelection({
        rows,
        getSelectedIds: () => selected.value,
        setSelectedIds,
    });

    return { rows, selected, setSelectedIds, selection };
};

describe('useRowSelection', () => {
    it('derives selected rows and summary flags for the current page', () => {
        const rows: Row[] = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
        const { rows: pageRows, selection, selected } = makeSelection(rows, ['c', 'ghost', 'a']);

        expect(selection.selectedSet.value.has('a')).toBe(true);
        expect(selection.selectedRows.value.map((row) => row.id)).toEqual(['a', 'c']);
        expect(selection.allSelected.value).toBe(false);
        expect(selection.someSelected.value).toBe(true);
        expect(selection.isSelected(rows[0])).toBe(true);
        expect(selection.isSelected(rows[1])).toBe(false);

        selected.value = ['a', 'b', 'c'];
        expect(selection.allSelected.value).toBe(true);
        expect(selection.someSelected.value).toBe(false);

        pageRows.value = [];
        expect(selection.allSelected.value).toBe(false);
        expect(selection.someSelected.value).toBe(false);
    });

    it('toggles one row while keeping off-page ids intact', () => {
        const rows: Row[] = [{ id: 'a' }, { id: 'b' }];
        const { selection, setSelectedIds } = makeSelection(rows, ['off-page']);

        selection.toggle(rows[0]);
        expect(setSelectedIds).toHaveBeenLastCalledWith(['off-page', 'a']);

        selection.toggle(rows[0]);
        expect(setSelectedIds).toHaveBeenLastCalledWith(['off-page']);
    });

    it('selects the page and deselects only the page on toggleAll', () => {
        const rows: Row[] = [{ id: 'a' }, { id: 'b' }];
        const { selection, selected } = makeSelection(rows, ['off-page', 'a']);

        selection.toggleAll();
        expect(selected.value).toEqual(['off-page', 'a', 'b']);

        selection.toggleAll();
        expect(selected.value).toEqual(['off-page']);
    });

    it('leaves off-page selection untouched when the current page is empty', () => {
        const { selection, selected } = makeSelection([], ['off-page']);

        selection.toggleAll();

        expect(selected.value).toEqual(['off-page']);
        expect(selection.allSelected.value).toBe(false);
    });
});
