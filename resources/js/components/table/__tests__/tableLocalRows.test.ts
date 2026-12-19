import { describe, expect, it } from 'vite-plus/test';

import { filterLocalRows, filterLocalRowsByFields, paginateLocalRows, sortLocalRows } from '../tableLocalRows';

interface TestRow {
    id: string;
    name?: string | null;
    count?: number;
}

interface FilterRow {
    id: string;
    status?: string | null;
    kind?: string | null;
    active?: boolean;
    level?: number | null;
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

describe('filterLocalRowsByFields', () => {
    it('matches exact string values and combines multiple filters with AND semantics', () => {
        const rows: FilterRow[] = [
            { id: 'row-1', status: 'published', kind: 'book' },
            { id: 'row-2', status: 'draft', kind: 'book' },
            { id: 'row-3', status: 'published', kind: 'audio' },
            { id: 'row-4', status: 'Published ', kind: 'book' },
        ];

        expect(ids(filterLocalRowsByFields(rows, [{ field: 'status', value: 'published' }]))).toEqual([
            'row-1',
            'row-3',
        ]);
        expect(
            ids(
                filterLocalRowsByFields(rows, [
                    { field: 'status', value: 'published' },
                    { field: 'kind', value: 'book' },
                ]),
            ),
        ).toEqual(['row-1']);
        expect(
            filterLocalRowsByFields(rows, [
                { field: 'status', value: 'published' },
                { field: 'kind', value: 'video' },
            ]),
        ).toEqual([]);
    });

    it('ignores empty, whitespace, null and undefined filters and rows with empty values', () => {
        const rows: FilterRow[] = [
            { id: 'row-empty', status: '' },
            { id: 'row-space', status: '   ' },
            { id: 'row-null', status: null },
            { id: 'row-missing' },
            { id: 'row-live', status: 'draft' },
        ];

        const noFilters = filterLocalRowsByFields(rows, []);
        expect(ids(noFilters)).toEqual(['row-empty', 'row-space', 'row-null', 'row-missing', 'row-live']);
        expect(noFilters).not.toBe(rows);

        expect(
            ids(
                filterLocalRowsByFields(rows, [
                    { field: 'status', value: '' },
                    { field: 'status', value: '   ' },
                    { field: 'status', value: null },
                    { field: 'status', value: undefined },
                ]),
            ),
        ).toEqual(['row-empty', 'row-space', 'row-null', 'row-missing', 'row-live']);

        expect(ids(filterLocalRowsByFields(rows, [{ field: 'status', value: 'draft' }]))).toEqual(['row-live']);
    });

    it('matches boolean and numeric row values through their stable string form', () => {
        const rows: FilterRow[] = [
            { id: 'row-true', active: true, level: 5 },
            { id: 'row-false', active: false, level: 10 },
            { id: 'row-none', active: undefined, level: null },
        ];

        expect(ids(filterLocalRowsByFields(rows, [{ field: 'active', value: 'true' }]))).toEqual(['row-true']);
        expect(ids(filterLocalRowsByFields(rows, [{ field: 'active', value: 'false' }]))).toEqual(['row-false']);
        expect(ids(filterLocalRowsByFields(rows, [{ field: 'level', value: '5' }]))).toEqual(['row-true']);
        expect(ids(filterLocalRowsByFields(rows, [{ field: 'level', value: '10' }]))).toEqual(['row-false']);
        expect(ids(filterLocalRowsByFields(rows, [{ field: 'level', value: '1' }]))).toEqual([]);
    });

    it('composes with local search, sorting and pagination in pipeline order', () => {
        interface PipelineRow {
            id: string;
            title: string;
            category: string;
            score: number;
        }

        const rows: PipelineRow[] = Array.from({ length: 40 }, (_, index) => {
            const number = index + 1;

            return {
                id: `row-${number}`,
                title: `مادة ${number}`,
                category: number % 2 === 0 ? 'علوم' : 'أدب',
                score: number,
            };
        });

        const searched = filterLocalRows(rows, 'مادة 2', (row) => row.title);
        const filtered = filterLocalRowsByFields(searched, [{ field: 'category', value: 'علوم' }]);
        const sorted = sortLocalRows(filtered, { field: 'score', direction: 'desc' });
        const page = paginateLocalRows(sorted, 2, 4);

        expect(sorted.map((row) => row.score)).toEqual([28, 26, 24, 22, 20, 2]);
        expect(page.rows.map((row) => row.score)).toEqual([20, 2]);
        expect(page.meta).toEqual({
            total: 6,
            per_page: 4,
            current_page: 2,
            last_page: 2,
            from: 5,
            to: 6,
        });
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
