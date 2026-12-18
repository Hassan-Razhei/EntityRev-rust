import { describe, expect, it } from 'vite-plus/test';

import { segmentEnd, segmentIdentifier, segmentStart, segmentTitle } from '../segmentEditor';

describe('segmentEditor helpers', () => {
    it('resolves segment identifiers from id, slug or index', () => {
        expect(segmentIdentifier({ id: 'id-1', slug: 'slug-1' })).toBe('id-1');
        expect(segmentIdentifier({ slug: 'slug-1' }, 3)).toBe('slug-1');
        expect(segmentIdentifier({}, 3)).toBe('segment-3');
        expect(segmentIdentifier({}, 0)).toBe('segment-0');
        expect(segmentIdentifier({ id: 42 })).toBe('42');
    });

    it('resolves the segment title from label, title or the fallback', () => {
        expect(segmentTitle({ label: 'Label', title: 'Title' })).toBe('Label');
        expect(segmentTitle({ title: 'Title' })).toBe('Title');
        expect(segmentTitle({})).toBe('مقطع غير مسمى');
    });

    it('resolves the segment start as a number or zero', () => {
        expect(segmentStart({ start: 12.5 })).toBe(12.5);
        expect(segmentStart({ start: '30' })).toBe(30);
        expect(segmentStart({ start: '' })).toBe(0);
        expect(segmentStart({ start: 'bad' })).toBe(0);
        expect(segmentStart({})).toBe(0);
    });

    it('resolves the segment end as a finite number or null', () => {
        expect(segmentEnd({ end: 20 })).toBe(20);
        expect(segmentEnd({ end: '25.5' })).toBe(25.5);
        expect(segmentEnd({ end: 0 })).toBe(0);
        expect(segmentEnd({ end: undefined })).toBeNull();
        expect(segmentEnd({ end: null as unknown as undefined })).toBeNull();
        expect(segmentEnd({ end: '' })).toBeNull();
        expect(segmentEnd({ end: 'bad' })).toBeNull();
        expect(segmentEnd({ end: Number.POSITIVE_INFINITY })).toBeNull();
    });
});
