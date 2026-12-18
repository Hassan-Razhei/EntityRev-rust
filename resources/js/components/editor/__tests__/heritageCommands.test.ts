import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorStore } from '../../../composables/editorStore';

const makeEditor = () => {
    const chain = {
        focus: vi.fn().mockReturnThis(),
        setPoetry: vi.fn().mockReturnThis(),
        setQuranicVerse: vi.fn().mockReturnThis(),
        run: vi.fn(),
    };

    return {
        editor: { chain: () => chain, on: vi.fn(), off: vi.fn() } as never,
        chain,
    };
};

describe('heritage commands', () => {
    const store = useEditorStore();

    afterEach(() => {
        store.setEditor(null);
    });

    it('executes the real poetry command with attributes', () => {
        const { editor, chain } = makeEditor();

        store.setEditor(editor);
        store.executeCommand('insertHeritagePoetry', { sadr: 'الصدر', ajuz: 'العجز' });

        expect(chain.setPoetry).toHaveBeenCalledWith({ sadr: 'الصدر', ajuz: 'العجز' });
        expect(chain.run).toHaveBeenCalled();
    });

    it('executes the Quran command with attributes', () => {
        const { editor, chain } = makeEditor();

        store.setEditor(editor);
        store.executeCommand('insertQuranicVerse', { text: 'آية', surah: 'الفاتحة', ayah: '1' });

        expect(chain.setQuranicVerse).toHaveBeenCalledWith({
            text: 'آية',
            surah: 'الفاتحة',
            ayah: '1',
        });
        expect(chain.run).toHaveBeenCalled();
    });

    it('returns false when no editor is attached', () => {
        store.setEditor(null);

        expect(store.executeCommand('insertHeritagePoetry', { sadr: 'x' })).toBe(false);
    });
});
