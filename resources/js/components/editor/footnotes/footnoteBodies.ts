// ─── Footnote body transfer ───────────────────────────────────────────────
// TypeScript port of the reference footnoteBodies.js. Footnote bodies live
// on the mark attributes; these helpers move them in and out of the document
// JSON when a caller needs to store them separately (legacy metadata flow).

import type { JSONContent } from '@tiptap/core';

import { normalizeFootnoteType, type FootnoteType } from './footnoteTypes';

const FOOTNOTE_MARK_NAME = 'scientificFootnote';

interface JsonMark {
    type?: string | { name?: string };
    attrs?: Record<string, unknown>;
}

type JsonNode = JSONContent & { marks?: JsonMark[] };

export interface FootnoteBody {
    type: FootnoteType;
    preview: string;
    content_json: JSONContent | null;
}

export type FootnoteBodies = Record<string, FootnoteBody>;

const markName = (mark: JsonMark | undefined): string | undefined =>
    typeof mark?.type === 'string' ? mark.type : mark?.type?.name;

const cloneNode = <T>(node: T): T => {
    if (!node || typeof node !== 'object') {
        return node;
    }

    const source = node as JsonNode;
    const copy: JsonNode = { ...source };

    if (Array.isArray(source.marks)) {
        copy.marks = source.marks.map((mark) => ({ ...mark, attrs: { ...mark.attrs } }));
    }

    if (Array.isArray(source.content)) {
        copy.content = source.content.map((child) => cloneNode(child));
    }

    return copy as T;
};

const walkMarks = (node: JsonNode | null | undefined, visitor: (mark: JsonMark) => void): void => {
    if (!node || typeof node !== 'object') {
        return;
    }

    if (Array.isArray(node.marks)) {
        node.marks.forEach((mark) => {
            if (markName(mark) === FOOTNOTE_MARK_NAME) {
                visitor(mark);
            }
        });
    }

    if (Array.isArray(node.content)) {
        node.content.forEach((child) => walkMarks(child as JsonNode, visitor));
    }
};

/** Keep only well-formed body entries so corrupted metadata never reaches the editor. */
export function normalizeFootnoteBodies(raw: unknown): FootnoteBodies {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return {};
    }

    const entries = Object.entries(raw as Record<string, unknown>)
        .filter(([id, value]) => id && value && typeof value === 'object')
        .map(([id, value]) => {
            const body = value as Record<string, unknown>;

            return [
                id,
                {
                    type: normalizeFootnoteType(body.type),
                    preview: typeof body.preview === 'string' ? body.preview : '',
                    content_json: (body.content_json as JSONContent | null | undefined) ?? null,
                },
            ] as const;
        });

    return Object.fromEntries(entries);
}

/** Collect the first body seen for each footnote id in a document. */
export function extractFootnoteBodies(doc: JsonNode | null | undefined): FootnoteBodies {
    const footnotes: FootnoteBodies = {};

    walkMarks(doc, (mark) => {
        const attrs = mark.attrs ?? {};
        const id = attrs.id;

        if (typeof id !== 'string' || id === '' || footnotes[id]) {
            return;
        }

        footnotes[id] = {
            type: normalizeFootnoteType(attrs.type),
            preview: typeof attrs.preview === 'string' ? attrs.preview : '',
            content_json: (attrs.content_json as JSONContent | null | undefined) ?? null,
        };
    });

    return footnotes;
}

/** Clone a document and remove footnote bodies from its marks. */
export function stripFootnoteBodies(doc: JsonNode): JsonNode {
    const clone = cloneNode(doc);

    walkMarks(clone, (mark) => {
        if (mark.attrs) {
            delete mark.attrs.content_json;
        }
    });

    return clone;
}

/** Clone a document and restore footnote bodies from a metadata map. */
export function injectFootnoteBodies(doc: JsonNode, rawFootnotes: unknown): JsonNode {
    const footnotes = normalizeFootnoteBodies(rawFootnotes);
    const clone = cloneNode(doc);

    walkMarks(clone, (mark) => {
        const attrs = mark.attrs ?? {};
        const id = attrs.id;

        if (typeof id !== 'string' || !footnotes[id]) {
            return;
        }

        mark.attrs = {
            ...attrs,
            type: attrs.type || footnotes[id].type,
            preview: attrs.preview || footnotes[id].preview,
            content_json: footnotes[id].content_json ?? null,
        };
    });

    return clone;
}
