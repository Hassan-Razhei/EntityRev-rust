import { describe, expect, it } from 'vite-plus/test';

import { normalizeTimeUpdate } from '../readerContract';

describe('normalizeTimeUpdate', () => {
    it('keeps a bare numeric timeupdate payload', () => {
        expect(normalizeTimeUpdate(12.5)).toBe(12.5);
        expect(normalizeTimeUpdate(0)).toBe(0);
        expect(normalizeTimeUpdate(-3)).toBe(-3);
    });

    it('normalizes the object payload emitted by the player', () => {
        expect(normalizeTimeUpdate({ currentTime: 42, duration: 120 })).toBe(42);
        expect(normalizeTimeUpdate({ currentTime: '18.5' })).toBe(18.5);
    });

    it('falls back to zero for invalid payloads', () => {
        expect(normalizeTimeUpdate(undefined)).toBe(0);
        expect(normalizeTimeUpdate(null)).toBe(0);
        expect(normalizeTimeUpdate({})).toBe(0);
        expect(normalizeTimeUpdate({ currentTime: 'nope' })).toBe(0);
        expect(normalizeTimeUpdate(Number.NaN)).toBe(0);
        expect(normalizeTimeUpdate(Number.POSITIVE_INFINITY)).toBe(0);
        expect(normalizeTimeUpdate({ currentTime: Number.NEGATIVE_INFINITY })).toBe(0);
    });
});
