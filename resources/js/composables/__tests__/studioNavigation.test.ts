import { describe, expect, it } from 'vite-plus/test';

import { STUDIO_VISIT_OPTIONS, studioVisitUrl } from '../studioNavigation';

describe('studio navigation', () => {
    it('builds a full-view url without a child id', () => {
        expect(studioVisitUrl('book', 'book-one')).toBe('/studio/book/book-one');
    });

    it('builds a node url with the child id', () => {
        expect(studioVisitUrl('audio', 'audio-one', 'node-1')).toBe('/studio/audio/audio-one/node-1');
    });

    it('encodes every path segment', () => {
        expect(studioVisitUrl('manuscript', 'book one/2', 'node 1')).toBe('/studio/manuscript/book%20one%2F2/node%201');
    });

    it('preserves Inertia state and scroll', () => {
        expect(STUDIO_VISIT_OPTIONS).toEqual({
            preserveState: true,
            preserveScroll: true,
        });
    });
});
