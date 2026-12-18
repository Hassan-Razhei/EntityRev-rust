import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vite-plus/test';

import {
    extractFootnoteBodies,
    injectFootnoteBodies,
    normalizeFootnoteBodies,
    stripFootnoteBodies,
} from '../footnoteBodies';

const footnoteMark = (id: string, content: unknown = { type: 'doc' }) => ({
    type: 'scientificFootnote',
    attrs: { id, type: 'sharh', preview: 'preview', content_json: content },
});

const doc = (): JSONContent => ({
    type: 'doc',
    content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'a', marks: [footnoteMark('f1')] }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'b', marks: [footnoteMark('f2', null)] }] },
    ],
});

describe('footnote body transfer', () => {
    it('extracts bodies by footnote id', () => {
        expect(extractFootnoteBodies(doc())).toEqual({
            f1: { type: 'sharh', preview: 'preview', content_json: { type: 'doc' } },
            f2: { type: 'sharh', preview: 'preview', content_json: null },
        });
    });

    it('strips bodies without mutating the source document', () => {
        const source = doc();
        const stripped = stripFootnoteBodies(source);

        expect(stripped.content![0].content![0].marks![0].attrs).not.toHaveProperty('content_json');
        expect(source.content![0].content![0].marks![0].attrs!.content_json).toEqual({ type: 'doc' });
    });

    it('injects bodies from metadata and preserves legacy text', () => {
        const stripped = stripFootnoteBodies(doc());
        const injected = injectFootnoteBodies(stripped, {
            f1: { type: 'tahqiq', preview: 'p', content_json: { type: 'doc', content: [] } },
        });

        expect(injected.content![0].content![0].marks![0].attrs!.content_json).toEqual({
            type: 'doc',
            content: [],
        });
        expect(injected.content![1].content![0].marks![0].attrs).not.toHaveProperty('content_json');
    });

    it('normalizes malformed metadata safely', () => {
        expect(normalizeFootnoteBodies(null)).toEqual({});
        expect(normalizeFootnoteBodies('not-a-map')).toEqual({});
        expect(normalizeFootnoteBodies(['x'])).toEqual({});
        expect(normalizeFootnoteBodies({ bad: 'x' })).toEqual({});
        expect(normalizeFootnoteBodies({ ok: { content_json: { type: 'doc' } } }).ok.type).toBe('comment');
    });
});
