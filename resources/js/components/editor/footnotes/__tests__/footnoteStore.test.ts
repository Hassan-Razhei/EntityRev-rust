import type { Editor } from '@tiptap/core';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useFootnoteStore } from '../footnoteStore';

const makeEditor = () => {
    const chain = {
        focus: vi.fn().mockReturnThis(),
        setTextSelection: vi.fn().mockReturnThis(),
        extendMarkRange: vi.fn().mockReturnThis(),
        updateAttributes: vi.fn().mockReturnThis(),
        run: vi.fn().mockReturnThis(),
    };

    return {
        editor: {
            state: { selection: { from: 2, to: 4 } },
            chain: () => chain,
        } as unknown as Editor,
        chain,
    };
};

describe('footnote store', () => {
    const store = useFootnoteStore();

    beforeEach(() => {
        store.closeEditor();
    });

    it('opens and closes the editor for a footnote', () => {
        const { editor } = makeEditor();

        store.openEditor(editor, 'f1', 'sharh', { type: 'doc' });

        expect(store.isOpen).toBe(true);
        expect(store.activeFootnoteId).toBe('f1');
        expect(store.activeFootnoteType).toBe('sharh');
        expect(store.activeFootnoteContent).toEqual({ type: 'doc' });
        expect(store.activeRange).toEqual({ from: 2, to: 4 });

        store.closeEditor();

        expect(store.isOpen).toBe(false);
        expect(store.activeFootnoteId).toBeNull();
        expect(store.activeEditor).toBeNull();
        expect(store.activeRange).toBeNull();
    });

    it('saves the body and preview through the editor chain', () => {
        const { editor, chain } = makeEditor();

        store.openEditor(editor, 'f1', 'comment', null);
        store.saveFootnote(
            {
                type: 'doc',
                content: [{ type: 'text', text: 'A long footnote body' }],
            },
            'tahqiq',
        );

        expect(chain.setTextSelection).toHaveBeenCalledWith({ from: 2, to: 4 });
        expect(chain.extendMarkRange).toHaveBeenCalledWith('scientificFootnote');
        expect(chain.updateAttributes).toHaveBeenCalledWith(
            'scientificFootnote',
            expect.objectContaining({
                id: 'f1',
                type: 'tahqiq',
                preview: 'A long footnote body ',
            }),
        );
        expect(chain.run).toHaveBeenCalled();
        expect(store.isOpen).toBe(false);
    });

    it('truncates a long preview and normalizes the stored type', () => {
        const { editor, chain } = makeEditor();

        store.openEditor(editor, 'f1', 'scholarly', null);
        store.saveFootnote({
            type: 'doc',
            content: [{ type: 'text', text: 'x'.repeat(80) }],
        });

        const attributes = chain.updateAttributes.mock.calls[0][1] as { preview: string; type: string };

        expect(attributes.type).toBe('tahqiq');
        expect(attributes.preview).toHaveLength(53);
        expect(attributes.preview.endsWith('...')).toBe(true);
    });

    it('does nothing when saving without an open footnote', () => {
        const { chain } = makeEditor();

        store.saveFootnote({ type: 'doc' }, 'comment');

        expect(chain.updateAttributes).not.toHaveBeenCalled();
    });
});
