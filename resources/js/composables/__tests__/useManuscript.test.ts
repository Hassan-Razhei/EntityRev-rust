import { describe, expect, it } from 'vite-plus/test';

import { calculateResize, parseFilename } from '../useManuscript';

describe('parseFilename', () => {
    it('keeps only the file stem of a URL', () => {
        expect(parseFilename('/media/ms/page-1.jpg')).toBe('page-1');
        expect(parseFilename('https://example.test/scans/folio-12.png')).toBe('folio-12');
        expect(parseFilename('no-extension')).toBe('no-extension');
    });

    it('returns N/A for missing or unusable URLs', () => {
        expect(parseFilename('')).toBe('N/A');
        expect(parseFilename(null)).toBe('N/A');
        expect(parseFilename(undefined)).toBe('N/A');
        expect(parseFilename('https://example.test/')).toBe('N/A');
    });
});

describe('calculateResize', () => {
    it('grows the current panel when dragging left in RTL', () => {
        expect(calculateResize(-10, 1000, 50, 50)).toEqual({ newCurrent: 51, newNext: 49 });
    });

    it('shrinks the current panel when dragging right in RTL', () => {
        expect(calculateResize(10, 1000, 50, 50)).toEqual({ newCurrent: 49, newNext: 51 });
    });

    it('refuses to make either panel narrower than 10%', () => {
        expect(calculateResize(10, 1000, 10, 90)).toBeNull();
        expect(calculateResize(-10, 1000, 90, 10)).toBeNull();
    });

    it('ignores an unusable container width', () => {
        expect(calculateResize(-10, 0, 50, 50)).toBeNull();
        expect(calculateResize(-10, Number.NaN, 50, 50)).toBeNull();
    });
});
