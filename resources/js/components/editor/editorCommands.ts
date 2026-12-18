// ─── Editor command registry ──────────────────────────────────────────────
// Typed port of the reference Core/editorCommands.js, limited to the
// commands supported by the MVP extension set (StarterKit + TextAlign).
// Stores and toolbars delegate here so the command surface cannot drift.

import type { Level } from '@tiptap/extension-heading';
import type { Editor } from '@tiptap/core';

import type { PoetryAttributes } from './heritage/PoetryExtension';
import type { QuranicVerseAttributes } from './heritage/QuranExtension';

export type EditorCommandName =
    | 'bold'
    | 'italic'
    | 'strike'
    | 'heading'
    | 'setParagraph'
    | 'bulletList'
    | 'orderedList'
    | 'code'
    | 'codeBlock'
    | 'blockquote'
    | 'horizontalRule'
    | 'undo'
    | 'redo'
    | 'textAlign'
    | 'alignRight'
    | 'alignCenter'
    | 'alignLeft'
    | 'alignJustify'
    | 'unsetAllMarks'
    | 'clearNodes'
    | 'insertHeritagePoetry'
    | 'insertQuranicVerse';

export type EditorCommandValue = number | string | Record<string, unknown> | null;

function isHeadingLevel(value: number): value is Level {
    return Number.isInteger(value) && value >= 1 && value <= 6;
}

/**
 * Run one editor command through a focused chain.
 *
 * Returns whether the command was recognized and ran; `value` carries the
 * heading level, text alignment or heritage attributes when the command
 * needs them.
 */
export function runEditorCommand(
    editor: Editor | null,
    command: EditorCommandName,
    value: EditorCommandValue = null,
): boolean {
    if (!editor) {
        return false;
    }

    const chain = editor.chain().focus();

    const commands: Record<EditorCommandName, () => boolean> = {
        bold: () => chain.toggleBold().run(),
        italic: () => chain.toggleItalic().run(),
        strike: () => chain.toggleStrike().run(),
        heading: () => {
            const level = Number(value);

            if (!isHeadingLevel(level)) {
                return false;
            }

            return chain.toggleHeading({ level }).run();
        },
        setParagraph: () => chain.setParagraph().run(),
        bulletList: () => chain.toggleBulletList().run(),
        orderedList: () => chain.toggleOrderedList().run(),
        code: () => chain.toggleCode().run(),
        codeBlock: () => chain.toggleCodeBlock().run(),
        blockquote: () => chain.toggleBlockquote().run(),
        horizontalRule: () => chain.setHorizontalRule().run(),
        undo: () => chain.undo().run(),
        redo: () => chain.redo().run(),
        textAlign: () => {
            if (typeof value !== 'string') {
                return false;
            }

            return chain.setTextAlign(value).run();
        },
        alignRight: () => chain.setTextAlign('right').run(),
        alignCenter: () => chain.setTextAlign('center').run(),
        alignLeft: () => chain.setTextAlign('left').run(),
        alignJustify: () => chain.setTextAlign('justify').run(),
        unsetAllMarks: () => chain.unsetAllMarks().run(),
        clearNodes: () => chain.clearNodes().run(),
        insertHeritagePoetry: () =>
            chain.setPoetry((typeof value === 'object' && value !== null ? value : {}) as PoetryAttributes).run(),
        insertQuranicVerse: () =>
            chain
                .setQuranicVerse((typeof value === 'object' && value !== null ? value : {}) as QuranicVerseAttributes)
                .run(),
    };

    const run = commands[command];

    if (!run) {
        return false;
    }

    return run();
}
