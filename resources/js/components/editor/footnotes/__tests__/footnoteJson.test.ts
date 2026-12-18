import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vite-plus/test';

import { parseFootnoteContentJson, ScientificFootnote } from '../FootnoteExtension';
import { extractFootnoteBodies, splitFootnoteBodies, stripFootnoteBodies } from '../footnoteJson';

const footnoteDoc = (): JSONContent => ({
    type: 'doc',
    content: [
        {
            type: 'paragraph',
            content: [
                {
                    type: 'text',
                    text: 'note',
                    marks: [
                        {
                            type: 'scientificFootnote',
                            attrs: { id: 'f1', content_json: { type: 'doc', content: [] } },
                        },
                        { type: 'bold' },
                    ],
                },
            ],
        },
    ],
});

describe('footnote JSON transfer', () => {
    it('splits bodies out of the document without mutating it', () => {
        const source = footnoteDoc();
        const { json, footnotes } = splitFootnoteBodies(source);

        expect(footnotes).toEqual({ f1: { type: 'doc', content: [] } });
        expect(json!.content![0].content![0].marks![0].attrs!.content_json).toBeNull();
        expect(json!.content![0].content![0].marks![1]).toEqual({ type: 'bold' });
        expect(source.content![0].content![0].marks![0].attrs!.content_json).toEqual({
            type: 'doc',
            content: [],
        });
    });

    it('extracts and strips through the shared split', () => {
        expect(extractFootnoteBodies(footnoteDoc())).toEqual({ f1: { type: 'doc', content: [] } });
        expect(stripFootnoteBodies(footnoteDoc())!.content![0].content![0].marks![0].attrs!.content_json).toBeNull();
    });

    it('handles missing documents', () => {
        expect(splitFootnoteBodies(null)).toEqual({ json: null, footnotes: {} });
        expect(extractFootnoteBodies(undefined)).toEqual({});
        expect(stripFootnoteBodies(null)).toBeNull();
    });
});

describe('parseFootnoteContentJson', () => {
    it('returns null for malformed JSON', () => {
        expect(parseFootnoteContentJson('{bad')).toBeNull();
    });

    it('returns null for empty or missing content', () => {
        expect(parseFootnoteContentJson('')).toBeNull();
        expect(parseFootnoteContentJson(null)).toBeNull();
        expect(parseFootnoteContentJson(undefined)).toBeNull();
    });

    it('returns null for JSON null and primitive values', () => {
        expect(parseFootnoteContentJson('null')).toBeNull();
        expect(parseFootnoteContentJson('"text"')).toBeNull();
        expect(parseFootnoteContentJson('42')).toBeNull();
    });

    it('returns parsed objects and arrays', () => {
        expect(parseFootnoteContentJson('{"type":"doc"}')).toEqual({ type: 'doc' });
        expect(parseFootnoteContentJson('[1]')).toEqual([1]);
    });
});

describe('scientific footnote content_json parseHTML', () => {
    const contentJsonAttribute = () =>
        (
            ScientificFootnote.config.addAttributes as () => Record<
                string,
                { parseHTML: (element: HTMLElement) => unknown }
            >
        )().content_json;

    const element = (attribute: string | null) => ({ getAttribute: () => attribute }) as unknown as HTMLElement;

    it('returns null for malformed data-content-json', () => {
        expect(contentJsonAttribute().parseHTML(element('{bad'))).toBeNull();
    });

    it('returns parsed data-content-json', () => {
        expect(contentJsonAttribute().parseHTML(element('{"type":"doc"}'))).toEqual({ type: 'doc' });
    });
});
