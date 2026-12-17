// ─── Media segment bounds ─────────────────────────────────────────────────
// Resolve segment bounds without requiring an explicit end. A missing end
// falls back to the next segment's start; the last open segment stays open.

import type { ReaderHierarchyNode } from './readerStore';

export interface ReaderSegment extends ReaderHierarchyNode {
    start_time: number;
    end_time: number | null;
}

export function resolveSegmentBounds(hierarchy: ReaderHierarchyNode[] = []): ReaderSegment[] {
    return hierarchy.map((node, index) => {
        const next = hierarchy[index + 1];
        const start = node.start_ms != null ? node.start_ms / 1000 : NaN;
        const nextStart = next?.start_ms != null ? next.start_ms / 1000 : NaN;
        const explicitEnd = node.end_ms != null ? node.end_ms / 1000 : NaN;

        const end = Number.isFinite(explicitEnd)
            ? explicitEnd
            : Number.isFinite(nextStart) && nextStart > start
              ? nextStart
              : null;

        return {
            ...node,
            start_time: Number.isFinite(start) ? start : 0,
            end_time: end,
        };
    });
}

export function isTimeInSegment(time: number, node: ReaderSegment): boolean {
    const start = Number(node.start_time) || 0;

    return time >= start && (node.end_time === null || time <= node.end_time);
}

export function segmentProgressPercent(time: number, node: ReaderSegment): number | null {
    if (node.end_time === null || node.end_time <= node.start_time) {
        return null;
    }

    const percent = ((time - node.start_time) / (node.end_time - node.start_time)) * 100;

    return Math.min(100, Math.max(0, percent));
}
