// ─── Segment link mark ─────────────────────────────────────────────────────
// TypeScript port of the reference Extensions/SegmentLink.js. Marks inline
// text as a jump target for the media player.

import { Mark, mergeAttributes, type Attributes } from '@tiptap/core';

export interface SegmentLinkOptions {
    /** Extra HTML attributes merged into the rendered span. */
    HTMLAttributes: Record<string, unknown>;
}

export type SegmentLinkAttributes = {
    segmentId?: string | null;
    startTime?: string | number | null;
    title?: string | null;
};

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        segmentLink: {
            /** Apply the segment link mark to the current selection. */
            setSegmentLink: (attributes: SegmentLinkAttributes) => ReturnType;
            /** Remove the segment link mark from the current selection. */
            unsetSegmentLink: () => ReturnType;
        };
    }
}

export const SegmentLink = Mark.create<SegmentLinkOptions>({
    name: 'segmentLink',

    addOptions() {
        return {
            HTMLAttributes: {},
        };
    },

    addAttributes(): Attributes {
        return {
            segmentId: {
                default: null,
                parseHTML: (element: HTMLElement): string | null =>
                    element.getAttribute('data-id') || element.getAttribute('data-segment-id'),
                renderHTML: (attributes: Record<string, unknown>): Record<string, string | null> => ({
                    'data-id': (attributes.segmentId as string | null | undefined) ?? null,
                }),
            },
            startTime: {
                default: null,
                parseHTML: (element: HTMLElement): string | null => element.getAttribute('data-start-time'),
                renderHTML: (
                    attributes: Record<string, unknown>,
                ): Record<string, string | number | null> => ({
                    'data-start-time': (attributes.startTime as string | number | null | undefined) ?? null,
                }),
            },
            title: {
                default: null,
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'span[data-segment-link]',
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return [
            'span',
            mergeAttributes(HTMLAttributes, {
                'data-segment-link': '',
                class: 'segment-link cursor-pointer text-blue-600 hover:text-blue-800 hover:underline font-semibold transition-colors',
                title: 'انقر للقفز إلى هذا المقطع في المشغل',
            }),
            0,
        ];
    },

    addCommands() {
        return {
            setSegmentLink:
                (attributes: SegmentLinkAttributes) =>
                ({ commands }) =>
                    commands.setMark(this.name, attributes),
            unsetSegmentLink:
                () =>
                ({ commands }) =>
                    commands.unsetMark(this.name),
        };
    },
});
