// ─── Segment editor contracts ─────────────────────────────────────────────
// Shared types for the audio transcription and video scene editors. Both
// panels edit the same MediaSegment rows the player uses, so the events stay
// interchangeable and EditorPane owns the API calls.

import type { MediaSegment } from '../../../composables/mediaStore';

export type SegmentEditorVariant = 'audio' | 'video';

export interface SegmentCreatePayload {
    title: string;
    start: number;
    end: number | null;
}

export interface SegmentEditorEmit {
    create: [payload: SegmentCreatePayload];
    update: [segment: MediaSegment];
    delete: [segment: MediaSegment];
    seek: [seconds: number];
    open: [segment: MediaSegment];
}

export function segmentIdentifier(segment: MediaSegment, index = 0): string {
    return String(segment.id ?? segment.slug ?? `segment-${index}`);
}

export function segmentTitle(segment: MediaSegment): string {
    return segment.label ?? segment.title ?? 'مقطع غير مسمى';
}

export function segmentStart(segment: MediaSegment): number {
    return Number(segment.start) || 0;
}

export function segmentEnd(segment: MediaSegment): number | null {
    if (segment.end === undefined || segment.end === null || segment.end === '') {
        return null;
    }

    const value = Number(segment.end);

    return Number.isFinite(value) ? value : null;
}
