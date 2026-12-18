import type { Editor } from '@tiptap/core';
import { describe, expect, it } from 'vite-plus/test';

import { runEditorCommand } from '../../editorCommands';
import { HEADING_LABELS, HEADING_LEVELS, TEXT_ALIGNMENTS, TOOLBAR_COMMANDS } from '../toolbarItems';

const makeEditor = () =>
    ({
        chain: () => {
            const chain: Record<string, unknown> = new Proxy(
                {},
                {
                    get: (_target, property: string) => (property === 'run' ? () => true : () => chain),
                },
            );

            return { focus: () => chain };
        },
    }) as unknown as Editor;

describe('toolbar vocabulary', () => {
    it('names the commands the toolbar actually dispatches', () => {
        expect(TOOLBAR_COMMANDS.BOLD).toBe('bold');
        expect(TOOLBAR_COMMANDS.PARAGRAPH).toBe('setParagraph');
        expect(TOOLBAR_COMMANDS.TEXT_ALIGN).toBe('textAlign');
        expect(TOOLBAR_COMMANDS.HERITAGE_POETRY).toBe('insertHeritagePoetry');
    });

    it('registers every toolbar command in the command registry', () => {
        const editor = makeEditor();

        for (const command of Object.values(TOOLBAR_COMMANDS)) {
            const value = command === 'heading' ? 1 : command === 'textAlign' ? 'right' : null;

            expect(runEditorCommand(editor, command, value), command).toBe(true);
        }
    });

    it('defines a label for every heading level in order', () => {
        expect([...HEADING_LEVELS]).toEqual([1, 2, 3, 4, 5, 6]);

        for (const level of HEADING_LEVELS) {
            expect(HEADING_LABELS[level]).toBeTruthy();
        }
    });

    it('lists each alignment once', () => {
        expect([...TEXT_ALIGNMENTS]).toEqual(['right', 'center', 'left', 'justify']);
        expect(new Set(TEXT_ALIGNMENTS).size).toBe(TEXT_ALIGNMENTS.length);
    });
});
