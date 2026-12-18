import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorStore } from '../editorStore';

const makeEditor = () => {
    const handlers: Record<string, () => void> = {};
    const undo = vi.fn(() => true);
    const redo = vi.fn(() => false);

    return {
        handlers,
        editor: {
            on: vi.fn((event: string, handler: () => void) => {
                handlers[event] = handler;
            }),
            off: vi.fn(),
            isActive: vi.fn(() => true),
            can: () => ({ undo, redo }),
        },
        undo,
        redo,
    };
};

describe('editor store toolbar reactivity', () => {
    const store = useEditorStore();

    beforeEach(() => {
        store.setEditor(null);
        store.revision = 0;
    });

    it('tracks editor transactions and selection updates', () => {
        const { editor, handlers, undo, redo } = makeEditor();

        store.setEditor(editor as never);

        expect(editor.on).toHaveBeenCalledWith('transaction', expect.any(Function));
        expect(editor.on).toHaveBeenCalledWith('selectionUpdate', expect.any(Function));

        handlers.transaction();
        handlers.selectionUpdate();

        expect(store.revision).toBe(2);
        expect(store.isActive('bold')).toBe(true);
        expect(store.canUndo).toBe(true);
        expect(store.canRedo).toBe(false);
        expect(undo).toHaveBeenCalled();
        expect(redo).toHaveBeenCalled();
    });

    it('detaches listeners from the previous editor', () => {
        const first = makeEditor();
        const second = makeEditor();

        store.setEditor(first.editor as never);
        store.setEditor(second.editor as never);

        expect(first.editor.off).toHaveBeenCalledWith('transaction', expect.any(Function));
        expect(first.editor.off).toHaveBeenCalledWith('selectionUpdate', expect.any(Function));
    });

    it('reports no active state or undo history without an editor', () => {
        store.setEditor(null);

        expect(store.isActive('bold')).toBe(false);
        expect(store.canUndo).toBe(false);
        expect(store.canRedo).toBe(false);
    });
});
