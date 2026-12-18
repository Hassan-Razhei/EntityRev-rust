// ─── Footnote JSON helpers ────────────────────────────────────────────────
// The footnote mark stores its rich body on `content_json`. Saves and exports
// split that body out (it travels in the footnote payload) and keep the mark
// itself in the document JSON.

import type { JSONContent } from '@tiptap/core';

export type FootnoteBodies = Record<string, unknown>;

interface SplitResult {
    json: JSONContent | null;
    footnotes: FootnoteBodies;
}

function splitNode(node: JSONContent, footnotes: FootnoteBodies): JSONContent {
    const copy: JSONContent = { ...node };

    if (Array.isArray(node.marks)) {
        copy.marks = node.marks.map((mark) => {
            if (mark.type !== 'scientificFootnote' || !mark.attrs) {
                return mark;
            }

            const id = typeof mark.attrs.id === 'string' ? mark.attrs.id : null;
            const body = mark.attrs.content_json;

            if (id && body !== null && body !== undefined) {
                footnotes[id] = body;
            }

            return { ...mark, attrs: { ...mark.attrs, content_json: null } };
        });
    }

    if (Array.isArray(node.content)) {
        copy.content = node.content.map((child) => splitNode(child, footnotes));
    }

    return copy;
}

/** Split a document JSON into a footnote-free copy and the footnote bodies. */
export function splitFootnoteBodies(json: JSONContent | null | undefined): SplitResult {
    if (!json) {
        return { json: null, footnotes: {} };
    }

    const footnotes: FootnoteBodies = {};

    return { json: splitNode(json, footnotes), footnotes };
}

/** The footnote bodies found anywhere in a document JSON. */
export function extractFootnoteBodies(json: JSONContent | null | undefined): FootnoteBodies {
    return splitFootnoteBodies(json).footnotes;
}

/** A copy of the document JSON with the footnote bodies removed from marks. */
export function stripFootnoteBodies(json: JSONContent | null | undefined): JSONContent | null {
    return splitFootnoteBodies(json).json;
}
