import { describe, expect, it } from 'vite-plus/test';

import { isTimeInSegment, resolveSegmentBounds, segmentProgressPercent, type ReaderSegment } from '../mediaSyncBounds';
import type { ReaderHierarchyNode } from '../readerStore';

const node = (
    id: string,
    start_ms: number | null,
    end_ms: number | null = null,
    overrides: Partial<ReaderHierarchyNode> = {},
): ReaderHierarchyNode => ({
    id,
    parent_id: null,
    title: `Node ${id}`,
    slug: id,
    node_type: 'segment',
    order: 1,
    depth: 0,
    is_leaf: true,
    start_ms,
    end_ms,
    ...overrides,
});

describe('media sync bounds', () => {
    it('falls back to the next segment start when an end is missing', () => {
        const segments = resolveSegmentBounds([node('a', 0), node('b', 10_000, 20_000), node('c', 20_000)]);

        expect(segments.map((segment) => segment.start_time)).toEqual([0, 10, 20]);
        expect(segments.map((segment) => segment.end_time)).toEqual([10, 20, null]);
    });

    it('keeps open-ended segments open and ignores unusable starts', () => {
        const segments = resolveSegmentBounds([node('a', 10_000), node('b', 5_000), node('c', null)]);

        expect(segments[0]?.end_time).toBeNull();
        expect(segments[1]?.start_time).toBe(5);
        expect(segments[1]?.end_time).toBeNull();
        expect(segments[2]?.start_time).toBe(0);
        expect(segments[2]?.end_time).toBeNull();
        expect(resolveSegmentBounds()).toEqual([]);
    });

    it('detects whether a time is inside a segment, including open ends', () => {
        const [closed, open] = resolveSegmentBounds([node('a', 0, 10_000), node('b', 20_000)]) as [
            ReaderSegment,
            ReaderSegment,
        ];

        expect(isTimeInSegment(0, closed)).toBe(true);
        expect(isTimeInSegment(10, closed)).toBe(true);
        expect(isTimeInSegment(10.1, closed)).toBe(false);
        expect(isTimeInSegment(-0.1, closed)).toBe(false);
        expect(isTimeInSegment(20, open)).toBe(true);
        expect(isTimeInSegment(5000, open)).toBe(true);
        expect(isTimeInSegment(19.9, open)).toBe(false);
    });

    it('returns a clamped progress percent and null for open or empty ranges', () => {
        const closed: ReaderSegment = { ...node('a', 10_000, 20_000), start_time: 10, end_time: 20 };
        const open: ReaderSegment = { ...node('b', 20_000), start_time: 20, end_time: null };
        const empty: ReaderSegment = { ...node('c', 10_000, 10_000), start_time: 10, end_time: 10 };

        expect(segmentProgressPercent(15, closed)).toBe(50);
        expect(segmentProgressPercent(5, closed)).toBe(0);
        expect(segmentProgressPercent(25, closed)).toBe(100);
        expect(segmentProgressPercent(25, open)).toBeNull();
        expect(segmentProgressPercent(10, empty)).toBeNull();
    });
});
