// ─── Full-view segment splitter ───────────────────────────────────────────
// TypeScript port of the reference Core/splitFullView.js: walk the aggregate
// Tiptap document and cut it at structure markers so a full-view save can
// send each child its own JSON slice.

import type { Mark, Node as ProseMirrorNode } from '@tiptap/pm/model';

export interface FullViewSegment {
    id: string;
    title: string;
    nodes: ProseMirrorNode[];
}

const markName = (mark: Mark): string => mark.type.name;

/**
 * Split a full-view document into the segments its markers describe.
 *
 * Supports heading markers (`structure-marker` + data-id), paragraph
 * markers (`structure-marker-text` + data-id) and legacy paragraph headings
 * carrying a `segmentLink` mark.
 */
export function splitFullViewSegments(doc: ProseMirrorNode | null | undefined): FullViewSegment[] {
    if (!doc) {
        return [];
    }

    const segments: FullViewSegment[] = [];
    let currentSegment: FullViewSegment | null = null;

    doc.forEach((node) => {
        const attrs = node.attrs as Record<string, unknown>;
        const classList = String(attrs.class ?? '');
        const childMarks: Mark[] = [];

        node.content.forEach((child) => {
            child.marks.forEach((mark) => childMarks.push(mark));
        });

        const legacyMark =
            childMarks.find((mark) => markName(mark) === 'segmentLink') ??
            node.marks.find((mark) => markName(mark) === 'segmentLink');

        const dataId = typeof attrs['data-id'] === 'string' ? attrs['data-id'] : '';
        const isHeadingMarker =
            node.type.name === 'heading' &&
            Boolean(dataId) &&
            (attrs['data-segment-link'] === 'true' || classList.includes('structure-marker'));

        const isParagraphMarker =
            node.type.name === 'paragraph' && Boolean(dataId) && classList.includes('structure-marker-text');

        const legacyId = legacyMark?.attrs.segmentId ?? legacyMark?.attrs.id;
        const isLegacyMarker = node.type.name === 'paragraph' && Boolean(legacyId);

        if (isHeadingMarker || isParagraphMarker || isLegacyMarker) {
            const id = dataId || (typeof legacyId === 'string' ? legacyId : '');

            if (!id) {
                return;
            }

            currentSegment = {
                id,
                title: node.textContent.trim().replace(/:$/, ''),
                nodes: [],
            };
            segments.push(currentSegment);

            return;
        }

        if (currentSegment) {
            currentSegment.nodes.push(node);
        }
    });

    return segments;
}
