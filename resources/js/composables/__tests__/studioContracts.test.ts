import { describe, expect, it } from 'vite-plus/test';

import { CONTENT_NODE_TYPES, allowedVisualMap, isAllowedContentNodeType } from '../studioContracts';

const ALLOWED_TYPES = ['sub-book', 'volume', 'part', 'bab', 'chapter', 'folio', 'page', 'segment', 'scene'];

const EDITOR_ONLY_TYPES = ['section', 'qism', 'masalah', 'paragraph', 'page_break_anchor'];

describe('visual map guard', () => {
    it('keeps only content node types and drops editor-only types', () => {
        const visualMap = {
            'sub-book': { tag: 'h1', behavior: 'container', label: 'كتاب فرعي' },
            volume: { tag: 'h2', behavior: 'container', label: 'مجلد' },
            part: { tag: 'h2', behavior: 'container', label: 'جزء' },
            bab: { tag: 'h3', behavior: 'container', label: 'باب' },
            chapter: { tag: 'h4', behavior: 'container', label: 'فصل' },
            folio: { tag: 'h4', behavior: 'marker', label: 'ورقة' },
            page: { tag: 'h4', behavior: 'marker', label: 'صفحة' },
            segment: { tag: 'h4', behavior: 'marker', label: 'مقطع' },
            scene: { tag: 'h4', behavior: 'marker', label: 'مشهد' },
            section: { tag: 'h5', behavior: 'container', label: 'قسم' },
            qism: { tag: 'h5', behavior: 'container', label: 'قسم فرعي' },
            masalah: { tag: 'h6', behavior: 'container', label: 'مسألة' },
            paragraph: { tag: 'p', behavior: 'container', label: 'فقرة' },
            page_break_anchor: { tag: 'span', behavior: 'marker', label: 'فاصل صفحة' },
        };

        const filtered = allowedVisualMap(visualMap);

        expect(Object.keys(filtered)).toEqual(ALLOWED_TYPES);

        for (const type of ALLOWED_TYPES) {
            expect(filtered[type]).toBe(visualMap[type as keyof typeof visualMap]);
        }

        for (const type of EDITOR_ONLY_TYPES) {
            expect(filtered).not.toHaveProperty(type);
            expect(visualMap).toHaveProperty(type);
        }
    });

    it('returns an empty map for missing or invalid input', () => {
        expect(allowedVisualMap(undefined)).toEqual({});
        expect(allowedVisualMap(null)).toEqual({});
        expect(allowedVisualMap([] as unknown as Record<string, unknown>)).toEqual({});
        expect(allowedVisualMap('not-a-map' as unknown as Record<string, unknown>)).toEqual({});
    });

    it('accepts every content node type and rejects editor-only or unknown types', () => {
        for (const type of ALLOWED_TYPES) {
            expect(isAllowedContentNodeType(type)).toBe(true);
        }

        for (const type of [...EDITOR_ONLY_TYPES, 'unknown', '', null, undefined, 42]) {
            expect(isAllowedContentNodeType(type)).toBe(false);
        }
    });

    it('matches the frozen content node contract exactly', () => {
        expect(ALLOWED_TYPES).toEqual([...CONTENT_NODE_TYPES]);
    });
});
