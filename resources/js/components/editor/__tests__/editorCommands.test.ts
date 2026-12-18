import type { Editor } from '@tiptap/core';
import { describe, expect, it } from 'vite-plus/test';

import { runEditorCommand, type EditorCommandName } from '../editorCommands';

interface ChainCall {
    method: string;
    args: unknown[];
}

const makeEditor = () => {
    const calls: ChainCall[] = [];

    const chain: Record<string, unknown> = new Proxy(
        {},
        {
            get(_target, property: string) {
                if (property === 'run') {
                    return () => {
                        calls.push({ method: 'run', args: [] });

                        return true;
                    };
                }

                return (...args: unknown[]) => {
                    calls.push({ method: property, args });

                    return chain;
                };
            },
        },
    );

    return {
        calls,
        editor: {
            chain: () => ({
                focus: () => chain,
            }),
        } as unknown as Editor,
    };
};

describe('runEditorCommand', () => {
    it('runs formatting and value-carrying commands', () => {
        const { calls, editor } = makeEditor();

        expect(runEditorCommand(editor, 'bold')).toBe(true);
        expect(runEditorCommand(editor, 'heading', 2)).toBe(true);
        expect(runEditorCommand(editor, 'textAlign', 'center')).toBe(true);
        expect(runEditorCommand(editor, 'alignRight')).toBe(true);

        expect(calls).toContainEqual({ method: 'toggleBold', args: [] });
        expect(calls).toContainEqual({ method: 'toggleHeading', args: [{ level: 2 }] });
        expect(calls).toContainEqual({ method: 'setTextAlign', args: ['center'] });
        expect(calls).toContainEqual({ method: 'setTextAlign', args: ['right'] });
    });

    it('runs heritage commands with their attributes', () => {
        const { calls, editor } = makeEditor();

        expect(runEditorCommand(editor, 'insertHeritagePoetry', { sadr: 'الصدر', ajuz: 'العجز' })).toBe(true);
        expect(runEditorCommand(editor, 'insertQuranicVerse', { text: 'آية', surah: 'الفاتحة', ayah: '1' })).toBe(true);

        expect(calls).toContainEqual({
            method: 'setPoetry',
            args: [{ sadr: 'الصدر', ajuz: 'العجز' }],
        });
        expect(calls).toContainEqual({
            method: 'setQuranicVerse',
            args: [{ text: 'آية', surah: 'الفاتحة', ayah: '1' }],
        });
    });

    it('falls back to empty heritage attributes for missing values', () => {
        const { calls, editor } = makeEditor();

        expect(runEditorCommand(editor, 'insertHeritagePoetry')).toBe(true);

        expect(calls).toContainEqual({ method: 'setPoetry', args: [{}] });
    });

    it('rejects invalid heading levels and alignment values without running a command', () => {
        const { calls, editor } = makeEditor();

        expect(runEditorCommand(editor, 'heading', 0)).toBe(false);
        expect(runEditorCommand(editor, 'heading', 7)).toBe(false);
        expect(runEditorCommand(editor, 'heading', 2.5)).toBe(false);
        expect(runEditorCommand(editor, 'textAlign', 42)).toBe(false);

        expect(calls).toEqual([]);
    });

    it('returns false for unknown commands and missing editors', () => {
        const { editor } = makeEditor();

        expect(runEditorCommand(editor, 'missing' as EditorCommandName)).toBe(false);
        expect(runEditorCommand(null, 'bold')).toBe(false);
    });
});
