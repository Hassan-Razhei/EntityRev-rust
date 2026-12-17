// ─── Structure-aware heading and paragraph ────────────────────────────────
// TypeScript port of the reference CustomHeading/CustomParagraph extensions.
// The Rust backend emits structure markers with bookkeeping attributes
// (segment id, type, start time, optimistic-concurrency hash); both nodes must
// round-trip those attributes through parse and render or segment navigation
// and save hashes break.

import type { Attribute, Attributes } from '@tiptap/core';
import { Heading } from '@tiptap/extension-heading';
import { Paragraph } from '@tiptap/extension-paragraph';

/**
 * HTML attributes mirrored from the backend markers. `data-folio` and
 * `data-page` are intentionally skipped.
 */
const STRUCTURE_ATTRIBUTES = [
    'class',
    'data-id',
    'data-type',
    'data-segment-link',
    'data-start-time',
    'data-content-hash',
] as const;

type StructureAttributeName = (typeof STRUCTURE_ATTRIBUTES)[number];

/** An attribute that reads its HTML counterpart and renders it when truthy. */
function structureAttribute(name: StructureAttributeName): Attribute {
    return {
        default: null,
        parseHTML: (element: HTMLElement): string | null => element.getAttribute(name),
        renderHTML: (attributes: Record<string, unknown>): Record<string, unknown> => {
            const value = attributes[name];

            return value ? { [name]: value } : {};
        },
    };
}

/** The shared structure attributes for a node. */
function structureAttributes(): Attributes {
    const attributes: Attributes = {};

    for (const name of STRUCTURE_ATTRIBUTES) {
        attributes[name] = structureAttribute(name);
    }

    return attributes;
}

/** Read the structure attributes off a parsed element. */
function parseStructureAttributes(element: HTMLElement): Record<StructureAttributeName, string | null> {
    return {
        class: element.getAttribute('class'),
        'data-id': element.getAttribute('data-id'),
        'data-type': element.getAttribute('data-type'),
        'data-segment-link': element.getAttribute('data-segment-link'),
        'data-start-time': element.getAttribute('data-start-time'),
        'data-content-hash': element.getAttribute('data-content-hash'),
    };
}

export const CustomHeading = Heading.extend({
    name: 'heading',

    addAttributes() {
        return {
            ...(this.parent?.() ?? {}),
            ...structureAttributes(),
        };
    },

    parseHTML() {
        return [
            {
                tag: 'h1, h2, h3, h4, h5, h6',
                getAttrs: (element: HTMLElement) => ({
                    level: Number.parseInt(element.tagName.substring(1), 10),
                    ...parseStructureAttributes(element),
                }),
                priority: 2000,
            },
        ];
    },
});

export const CustomParagraph = Paragraph.extend({
    name: 'paragraph',

    addAttributes() {
        return {
            ...(this.parent?.() ?? {}),
            ...structureAttributes(),
        };
    },

    parseHTML() {
        return [
            {
                tag: 'p',
                getAttrs: (element: HTMLElement) => parseStructureAttributes(element),
                priority: 1000,
            },
        ];
    },
});
