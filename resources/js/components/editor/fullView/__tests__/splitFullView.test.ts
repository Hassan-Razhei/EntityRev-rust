import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { describe, expect, it } from 'vite-plus/test';

import { splitFullViewSegments } from '../splitFullView';

interface FakeMark {
    type: { name: string };
    attrs: Record<string, unknown>;
}

interface FakeChild {
    marks: FakeMark[];
}

const node = (
    type: string,
    attrs: Record<string, unknown> = {},
    text = '',
    content: FakeChild[] = [],
    marks: FakeMark[] = [],
) => ({
    type: { name: type },
    attrs,
    textContent: text,
    content: { forEach: (callback: (child: FakeChild) => void) => content.forEach(callback) },
    marks,
});

const doc = (nodes: ReturnType<typeof node>[]) =>
    ({
        forEach: (callback: (child: ReturnType<typeof node>) => void) => nodes.forEach(callback),
    }) as unknown as ProseMirrorNode;

describe('splitFullViewSegments', () => {
    it('splits heading structure markers', () => {
        const first = node(
            'heading',
            { class: 'structure-marker', 'data-id': 'a', 'data-segment-link': 'true' },
            'المقطع الأول',
        );
        const body = node('paragraph', {}, 'محتوى');
        const second = node('heading', { class: 'structure-marker', 'data-id': 'b' }, 'المقطع الثاني:');

        const segments = splitFullViewSegments(doc([first, body, second]));

        expect(segments.map((segment) => segment.id)).toEqual(['a', 'b']);
        expect(segments[0].nodes).toEqual([body]);
        expect(segments[0].title).toBe('المقطع الأول');
        expect(segments[1].nodes).toEqual([]);
        expect(segments[1].title).toBe('المقطع الثاني');
    });

    it('splits paragraph markers', () => {
        const marker = node('paragraph', { class: 'structure-marker-text', 'data-id': 'p1' }, 'فقرة');
        const body = node('paragraph', {}, 'نص');

        const segments = splitFullViewSegments(doc([marker, body]));

        expect(segments).toHaveLength(1);
        expect(segments[0].id).toBe('p1');
        expect(segments[0].title).toBe('فقرة');
        expect(segments[0].nodes).toEqual([body]);
    });

    it('keeps legacy segmentLink paragraph headings working', () => {
        const mark: FakeMark = { type: { name: 'segmentLink' }, attrs: { segmentId: 'legacy-1' } };
        const marker = node('paragraph', {}, 'قديم', [{ marks: [mark] }]);
        const body = node('paragraph', {}, 'نص');

        const segments = splitFullViewSegments(doc([marker, body]));

        expect(segments[0].id).toBe('legacy-1');
        expect(segments[0].nodes).toEqual([body]);
    });

    it('ignores markers without an id and content before the first marker', () => {
        const orphan = node('paragraph', {}, 'قبل');
        const broken = node('heading', { class: 'structure-marker' }, 'بلا معرّف');
        const marker = node('heading', { class: 'structure-marker', 'data-id': 'a' }, 'أ');
        const body = node('paragraph', {}, 'محتوى');

        const segments = splitFullViewSegments(doc([orphan, broken, marker, body]));

        expect(segments).toHaveLength(1);
        expect(segments[0].id).toBe('a');
        expect(segments[0].nodes).toEqual([body]);
    });

    it('returns an empty list for a missing document', () => {
        expect(splitFullViewSegments(null)).toEqual([]);
        expect(splitFullViewSegments(undefined)).toEqual([]);
    });
});
