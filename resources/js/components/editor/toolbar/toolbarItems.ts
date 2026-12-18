// ─── Toolbar vocabulary ──────────────────────────────────────────────────
// Typed port of the reference Core/Constants/toolbarItems.js. Groups read
// their command names, heading levels and alignments from here so the
// toolbar, the slash menu and the command registry cannot drift apart.

import type { EditorCommandName } from '../editorCommands';

/** Command names the toolbar buttons dispatch through the store. */
export const TOOLBAR_COMMANDS = {
    BOLD: 'bold',
    ITALIC: 'italic',
    STRIKE: 'strike',
    CODE: 'code',
    HEADING: 'heading',
    PARAGRAPH: 'setParagraph',
    BULLET_LIST: 'bulletList',
    ORDERED_LIST: 'orderedList',
    BLOCKQUOTE: 'blockquote',
    CODE_BLOCK: 'codeBlock',
    HORIZONTAL_RULE: 'horizontalRule',
    UNDO: 'undo',
    REDO: 'redo',
    TEXT_ALIGN: 'textAlign',
    ALIGN_RIGHT: 'alignRight',
    ALIGN_CENTER: 'alignCenter',
    ALIGN_LEFT: 'alignLeft',
    ALIGN_JUSTIFY: 'alignJustify',
    UNSET_ALL_MARKS: 'unsetAllMarks',
    CLEAR_NODES: 'clearNodes',
    HERITAGE_POETRY: 'insertHeritagePoetry',
    QURANIC_VERSE: 'insertQuranicVerse',
} as const satisfies Record<string, EditorCommandName>;

export type ToolbarCommand = (typeof TOOLBAR_COMMANDS)[keyof typeof TOOLBAR_COMMANDS];

/** Heading levels offered by the structure menu. */
export const HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const;

export type HeadingLevel = (typeof HEADING_LEVELS)[number];

export const HEADING_LABELS: Record<HeadingLevel, string> = {
    1: 'عنوان رئيسي 1',
    2: 'عنوان فرعي 2',
    3: 'عنوان صغير 3',
    4: 'عنوان مقطع 4',
    5: 'عنوان فرعي 5',
    6: 'عنوان فرعي 6',
};

/** Text alignments supported by the TextAlign extension. */
export const TEXT_ALIGNMENTS = ['right', 'center', 'left', 'justify'] as const;

export type TextAlignment = (typeof TEXT_ALIGNMENTS)[number];
