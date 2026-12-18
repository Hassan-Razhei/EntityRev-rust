// ─── Scientific footnote mark ─────────────────────────────────────────────
// TypeScript port of the reference FootnoteExtension.js: an inline <sup>
// marker whose body is stored on the mark. Bodies are rendered back into
// data attributes so they survive the HTML-only save contract.

import { Mark, mergeAttributes, type Attributes } from '@tiptap/core';
import type { Editor, JSONContent } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

import { FOOTNOTE_TYPES, normalizeFootnoteType } from './footnoteTypes';

export type FootnoteContent = JSONContent | JSONContent[] | null;

export interface FootnoteAttributes {
    id?: string | null;
    type?: string;
    preview?: string;
    content_json?: FootnoteContent;
}

/** Parse a serialized footnote body, treating malformed or primitive JSON as missing. */
export function parseFootnoteContentJson(raw: string | null | undefined): FootnoteContent {
    if (!raw) {
        return null;
    }

    let parsed: unknown;

    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }

    if (parsed === null || typeof parsed !== 'object') {
        return null;
    }

    return parsed as FootnoteContent;
}

/** Serialize a footnote body for the data attribute; legacy strings pass through. */
function serializeFootnoteContentJson(value: unknown): string | null {
    if (value === null || value === undefined) {
        return null;
    }

    if (typeof value === 'string') {
        return value === '' ? null : value;
    }

    try {
        return JSON.stringify(value);
    } catch {
        return null;
    }
}

/** A collision-resistant id without pulling in a uuid dependency. */
export function newFootnoteId(): string {
    const cryptoApi = typeof globalThis.crypto === 'undefined' ? null : globalThis.crypto;

    if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
        return cryptoApi.randomUUID();
    }

    return `fn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        scientificFootnote: {
            /** Insert a new footnote marker at the selection. */
            insertFootnote: (attributes?: FootnoteAttributes) => ReturnType;
            /** Apply the footnote mark to the selection. */
            setFootnote: (attributes?: FootnoteAttributes) => ReturnType;
            /** Toggle the footnote mark on the selection. */
            toggleFootnote: (attributes?: FootnoteAttributes) => ReturnType;
            /** Remove the footnote mark from the selection. */
            unsetFootnote: () => ReturnType;
        };
    }
}

export const ScientificFootnote = Mark.create({
    name: 'scientificFootnote',

    addAttributes(): Attributes {
        return {
            id: {
                default: null,
                parseHTML: (element: HTMLElement): string | null => element.getAttribute('data-id'),
                renderHTML: (attributes: Record<string, unknown>): Record<string, string> => {
                    const id = typeof attributes.id === 'string' ? attributes.id : null;

                    return id ? { 'data-id': id } : {};
                },
            },
            type: {
                default: FOOTNOTE_TYPES.COMMENT,
                parseHTML: (element: HTMLElement): string => normalizeFootnoteType(element.getAttribute('data-type')),
                renderHTML: (attributes: Record<string, unknown>): Record<string, string> => ({
                    'data-type': normalizeFootnoteType(attributes.type),
                }),
            },
            preview: {
                default: '',
                parseHTML: (element: HTMLElement): string => element.getAttribute('data-preview') ?? '',
                renderHTML: (attributes: Record<string, unknown>): Record<string, string> => {
                    const preview = typeof attributes.preview === 'string' ? attributes.preview : '';

                    return preview ? { 'data-preview': preview } : {};
                },
            },
            content_json: {
                default: null,
                parseHTML: (element: HTMLElement): FootnoteContent =>
                    parseFootnoteContentJson(element.getAttribute('data-content-json')),
                renderHTML: (attributes: Record<string, unknown>): Record<string, string> => {
                    const raw = serializeFootnoteContentJson(attributes.content_json);

                    return raw ? { 'data-content-json': raw } : {};
                },
            },
        };
    },

    parseHTML() {
        return [{ tag: 'span[data-footnote]' }, { tag: 'sup.scientific-footnote' }];
    },

    renderHTML({ HTMLAttributes }) {
        return [
            'sup',
            mergeAttributes(HTMLAttributes, {
                'data-footnote': '',
                class: 'scientific-footnote cursor-pointer text-blue-600 font-bold hover:underline select-none',
            }),
            0,
        ];
    },

    addCommands() {
        return {
            insertFootnote:
                (attributes: FootnoteAttributes = {}) =>
                ({ commands }) => {
                    const footnoteId = attributes.id || newFootnoteId();

                    return commands.insertContent({
                        type: 'text',
                        text: '[?]',
                        marks: [
                            {
                                type: this.name,
                                attrs: {
                                    ...attributes,
                                    type: normalizeFootnoteType(attributes.type),
                                    id: footnoteId,
                                },
                            },
                        ],
                    });
                },
            setFootnote:
                (attributes: FootnoteAttributes = {}) =>
                ({ commands }) =>
                    commands.setMark(this.name, {
                        ...attributes,
                        id: attributes.id || newFootnoteId(),
                    }),
            toggleFootnote:
                (attributes: FootnoteAttributes = {}) =>
                ({ commands }) =>
                    commands.toggleMark(this.name, {
                        ...attributes,
                        id: attributes.id || newFootnoteId(),
                    }),
            unsetFootnote:
                () =>
                ({ commands }) =>
                    commands.unsetMark(this.name),
        };
    },

    addProseMirrorPlugins() {
        const markName = this.name;

        return [
            new Plugin({
                key: new PluginKey('scientificFootnoteRenumbering'),
                appendTransaction: (transactions, _oldState, newState) => {
                    // Only renumber after a real document change, and only when
                    // a footnote placeholder could exist.
                    if (!transactions.some((tr) => tr.docChanged)) {
                        return null;
                    }

                    if (!newState.doc.textContent.includes('[')) {
                        return null;
                    }

                    const markType = newState.schema.marks[markName];

                    if (!markType) {
                        return null;
                    }

                    const changes: Array<{ from: number; to: number; text: string }> = [];
                    let currentIndex = 1;
                    let lastSeenId: unknown = null;

                    newState.doc.descendants((node, pos) => {
                        const mark = node.marks.find((candidate) => candidate.type === markType);

                        if (mark && node.isText) {
                            const footnoteId = mark.attrs.id;

                            // Consecutive marked text with the same id is one
                            // footnote and keeps a single number.
                            if (footnoteId !== lastSeenId) {
                                const expectedText = `[${currentIndex}]`;

                                if (node.text !== expectedText) {
                                    changes.push({
                                        from: pos,
                                        to: pos + (node.text?.length ?? 0),
                                        text: expectedText,
                                    });
                                }

                                currentIndex++;
                                lastSeenId = footnoteId;
                            }
                        } else if (!mark) {
                            lastSeenId = null;
                        }

                        return true;
                    });

                    if (changes.length === 0) {
                        return null;
                    }

                    const tr = newState.tr;

                    // Apply in reverse so earlier positions stay valid.
                    changes.reverse().forEach((change) => {
                        tr.insertText(change.text, change.from, change.to);
                    });

                    return tr.docChanged ? tr : null;
                },
            }),
        ];
    },
});

/** Insert a footnote marker through the registered command. */
export function insertFootnoteMark(editor: Editor | null, attributes: FootnoteAttributes = {}): boolean {
    if (!editor) {
        return false;
    }

    return editor
        .chain()
        .focus()
        .insertFootnote({ type: FOOTNOTE_TYPES.COMMENT, ...attributes })
        .run();
}

/** The footnote mark under the selection, if any. */
export function currentFootnote(editor: Editor): FootnoteAttributes | null {
    const attributes = editor.getAttributes('scientificFootnote');

    if (typeof attributes.id !== 'string' || attributes.id === '') {
        return null;
    }

    return attributes as FootnoteAttributes;
}

export default ScientificFootnote;
