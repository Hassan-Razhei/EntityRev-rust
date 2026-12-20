import { describe, expect, it } from 'vite-plus/test';

import { dbColumns, internalHref } from '../tableContracts';

describe('internalHref', () => {
    it('accepts trimmed root-relative paths', () => {
        expect(internalHref('/')).toBe('/');
        expect(internalHref('/books')).toBe('/books');
        expect(internalHref('/books/1?tab=edit#details')).toBe('/books/1?tab=edit#details');
        expect(internalHref('  /series/one  ')).toBe('/series/one');
    });

    it('rejects external, protocol-relative, backslash and non-string values', () => {
        for (const value of [
            null,
            undefined,
            42,
            {},
            '',
            'books',
            'https://example.com/books',
            'http://example.com',
            'javascript:alert(1)',
            '//evil.example/books',
            '/\\evil.example/books',
            '/books\\evil',
        ]) {
            expect(internalHref(value)).toBeNull();
        }
    });
});

describe('dbColumns', () => {
    it('maps database specs to table columns with defaults', () => {
        const columns = dbColumns([
            { column: 'id', label: 'المعرّف' },
            { column: 'title', label: 'العنوان' },
            {
                column: 'slug',
                label: 'الرابط',
                cell: 'link',
                align: 'end',
                sortKey: 'slug',
                sortInitial: 'desc',
                sortField: 'slug',
                width: 'w-32',
            },
            { column: 'checksum_sha256', label: 'البصمة', mono: false },
            { column: 'updated_at', label: 'آخر تحديث' },
        ]);

        expect(columns).toHaveLength(5);
        expect(columns[0]).toMatchObject({
            key: 'id',
            label: 'المعرّف',
            field: 'db.id',
            mono: true,
            truncate: true,
            class: 'max-w-64',
        });
        expect(columns[1]).toMatchObject({ key: 'title', field: 'db.title', mono: false });
        expect(columns[2]).toMatchObject({
            key: 'slug',
            field: 'db.slug',
            cell: 'link',
            align: 'end',
            sortKey: 'slug',
            sortInitial: 'desc',
            sortField: 'slug',
            width: 'w-32',
            mono: true,
            truncate: true,
        });
        expect(columns[3]).toMatchObject({ mono: false });
        expect(columns[4]).toMatchObject({ mono: true });
    });

    it('recognizes the automatic monospace columns and returns an empty list for no specs', () => {
        const columns = dbColumns([
            { column: 'book_id', label: 'a' },
            { column: 'serial_number', label: 'b' },
            { column: 'canonical_urn', label: 'c' },
            { column: 'path', label: 'd' },
            { column: 'description', label: 'e' },
            { column: 'title', label: 'f', mono: true },
        ]);

        expect(columns.map((column) => column.mono)).toEqual([true, true, true, true, false, true]);
        expect(dbColumns([])).toEqual([]);
    });
});
