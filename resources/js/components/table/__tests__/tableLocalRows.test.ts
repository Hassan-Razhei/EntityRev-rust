import { describe, expect, it } from 'vite-plus/test';

import { filterLocalRows, paginateLocalRows, sortLocalRows } from '../tableLocalRows';

interface TestRow {
    id: string;
    name?: string | null;
    count?: number;
}

const ids = (rows: { id: string }[]): string[] => rows.map((row) => row.id);

describe('filterLocalRows', () => {
    it('filters case-insensitively by the configured search text and ignores blank terms', () => {
        const rows: TestRow[] = [
            { id: 'row-1', name: 'كتاب البداية' },
            { id: 'row-2', name: 'مخطوطة النهاية' },
        ];

        expect(filterLocalRows(rows, '  البداية ')).toEqual([rows[0]]);
        expect(filterLocalRows(rows, '')).toEqual(rows);
        expect(filterLocalRows(rows, '   ')).toEqual(rows);
        expect(filterLocalRows(rows, 'النهاية')).toEqual([rows[1]]);
    });

    it('searches string and number fields by default but skips ids and URLs', () => {
        const rows = [
            { id: 'secret-id', title: 'كتاب', editions: 3, website_url: '/hidden-path' },
            { id: 'other-id', title: 'مخطوطة', editions: 7, website_url: '/other-hidden' },
        ];

        expect(filterLocalRows(rows, '3')).toEqual([rows[0]]);
        expect(filterLocalRows(rows, 'مخطوطة')).toEqual([rows[1]]);
        expect(filterLocalRows(rows, 'secret')).toEqual([]);
        expect(filterLocalRows(rows, 'hidden')).toEqual([]);
    });

    it('uses a caller-provided projection when given', () => {
        const rows: TestRow[] = [
            { id: 'row-1', name: 'أول' },
            { id: 'row-2', name: 'ثانٍ' },
        ];

        expect(filterLocalRows(rows, 'ثان', (row) => row.name ?? '')).toEqual([rows[1]]);
        expect(filterLocalRows(rows, 'row-1', (row) => row.id)).toEqual([rows[0]]);
    });
});

describe('sortLocalRows', () => {
    it('sorts text with Arabic localeCompare ascending and descending without mutating the source', () => {
        const rows: TestRow[] = [
            { id: 'row-1', name: 'بكر' },
            { id: 'row-2', name: 'أحمد' },
            { id: 'row-3', name: 'تميم' },
        ];
        const sourceOrder = ids(rows);

        expect(ids(sortLocalRows(rows, { field: 'name', direction: 'asc' }))).toEqual(['row-2', 'row-1', 'row-3']);
        expect(ids(sortLocalRows(rows, { field: 'name', direction: 'desc' }))).toEqual(['row-3', 'row-1', 'row-2']);
        expect(ids(rows)).toEqual(sourceOrder);
    });

    it('compares numeric fields numerically instead of lexically', () => {
        const rows: TestRow[] = [
            { id: 'ten', count: 10 },
            { id: 'two', count: 2 },
            { id: 'one', count: 1 },
        ];

        expect(ids(sortLocalRows(rows, { field: 'count', direction: 'asc' }))).toEqual(['one', 'two', 'ten']);
        expect(ids(sortLocalRows(rows, { field: 'count', direction: 'desc' }))).toEqual(['ten', 'two', 'one']);
    });

    it('keeps null, undefined and empty values last in both directions and orders ties by id', () => {
        const rows: TestRow[] = [
            { id: 'row-b', name: 'ب' },
            { id: 'row-null', name: null },
            { id: 'row-a', name: 'أ' },
            { id: 'row-empty', name: '   ' },
            { id: 'row-missing' },
            { id: 'row-c', name: 'ب' },
        ];

        expect(ids(sortLocalRows(rows, { field: 'name', direction: 'asc' }))).toEqual([
            'row-a',
            'row-b',
            'row-c',
            'row-empty',
            'row-missing',
            'row-null',
        ]);
        expect(ids(sortLocalRows(rows, { field: 'name', direction: 'desc' }))).toEqual([
            'row-b',
            'row-c',
            'row-a',
            'row-empty',
            'row-missing',
            'row-null',
        ]);
    });

    it('returns a copy of the rows when no sort is selected', () => {
        const rows: TestRow[] = [
            { id: 'row-1', name: 'ب' },
            { id: 'row-2', name: 'أ' },
        ];
        const sorted = sortLocalRows(rows, null);

        expect(ids(sorted)).toEqual(['row-1', 'row-2']);
        expect(sorted).not.toBe(rows);
    });
});

describe('paginateLocalRows', () => {
    const rows = Array.from({ length: 30 }, (_, index) => ({ id: `row-${index + 1}` }));

    it('slices the first page with synthetic metadata', () => {
        const result = paginateLocalRows(rows, 1, 25);

        expect(result.rows).toHaveLength(25);
        expect(ids(result.rows)[0]).toBe('row-1');
        expect(ids(result.rows)[24]).toBe('row-25');
        expect(result.meta).toEqual({
            total: 30,
            per_page: 25,
            current_page: 1,
            last_page: 2,
            from: 1,
            to: 25,
        });
    });

    it('slices the last page and clamps an out-of-range requested page', () => {
        const lastPage = paginateLocalRows(rows, 2, 25);

        expect(lastPage.rows).toHaveLength(5);
        expect(ids(lastPage.rows)).toEqual(['row-26', 'row-27', 'row-28', 'row-29', 'row-30']);
        expect(lastPage.meta).toEqual({
            total: 30,
            per_page: 25,
            current_page: 2,
            last_page: 2,
            from: 26,
            to: 30,
        });

        const clamped = paginateLocalRows(rows, 99, 25);
        expect(clamped.meta.current_page).toBe(2);
        expect(clamped.rows).toHaveLength(5);
    });

    it('handles larger page sizes and empty lists', () => {
        const all = paginateLocalRows(rows, 2, 50);
        expect(all.rows).toHaveLength(30);
        expect(all.meta).toEqual({
            total: 30,
            per_page: 50,
            current_page: 1,
            last_page: 1,
            from: 1,
            to: 30,
        });

        const empty = paginateLocalRows([], 3, 25);
        expect(empty.rows).toEqual([]);
        expect(empty.meta).toEqual({
            total: 0,
            per_page: 25,
            current_page: 1,
            last_page: 1,
            from: null,
            to: null,
        });
    });
});
