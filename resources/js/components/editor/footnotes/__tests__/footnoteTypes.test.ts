import { describe, expect, it } from 'vite-plus/test';

import { FOOTNOTE_LABELS, FOOTNOTE_TYPES, normalizeFootnoteType } from '../footnoteTypes';

describe('footnote type vocabulary', () => {
    it('normalizes legacy values to the current vocabulary', () => {
        expect(normalizeFootnoteType('normal')).toBe(FOOTNOTE_TYPES.COMMENT);
        expect(normalizeFootnoteType('scholarly')).toBe(FOOTNOTE_TYPES.TAHQIQ);
        expect(normalizeFootnoteType('sharh')).toBe(FOOTNOTE_TYPES.SHARH);
        expect(normalizeFootnoteType('unknown')).toBe(FOOTNOTE_TYPES.COMMENT);
    });

    it('trims stored values and falls back for non-strings', () => {
        expect(normalizeFootnoteType('  takhrij  ')).toBe(FOOTNOTE_TYPES.TAKHRIJ);
        expect(normalizeFootnoteType(null)).toBe(FOOTNOTE_TYPES.COMMENT);
        expect(normalizeFootnoteType(42)).toBe(FOOTNOTE_TYPES.COMMENT);
    });

    it('has a label for every current type', () => {
        Object.values(FOOTNOTE_TYPES).forEach((type) => {
            expect(FOOTNOTE_LABELS[type]).toBeTruthy();
        });
    });
});
