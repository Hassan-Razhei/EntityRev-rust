// ─── Slash command catalogue ──────────────────────────────────────────────
// TypeScript port of the reference Commands/SuggestionUtils.js items list.
// Every entry routes through the shared editor command registry so the slash
// menu and the toolbar cannot drift apart.

import type { Editor } from '@tiptap/core';

import { runEditorCommand, type EditorCommandName } from '../editorCommands';
import { insertFootnoteMark } from '../footnotes/FootnoteExtension';
import { FOOTNOTE_TYPES } from '../footnotes/footnoteTypes';
import { TOOLBAR_COMMANDS } from '../toolbar/toolbarItems';

export interface CommandRange {
    from: number;
    to: number;
}

export interface CommandItem {
    title: string;
    icon: string;
    command: (props: { editor: Editor; range: CommandRange }) => void;
}

const ARABIC_TATWEEL = 0x640;
const ARABIC_DIACRITICS_START = 0x64b;
const ARABIC_DIACRITICS_END = 0x65f;
const ARABIC_SUPERSCRIPT_ALEF = 0x670;

/** Strip tatweel and diacritics before matching Arabic titles. */
const normalizeArabic = (value: string): string =>
    Array.from(value)
        .filter((char) => {
            const code = char.codePointAt(0) ?? 0;

            return (
                code !== ARABIC_TATWEEL &&
                code !== ARABIC_SUPERSCRIPT_ALEF &&
                (code < ARABIC_DIACRITICS_START || code > ARABIC_DIACRITICS_END)
            );
        })
        .join('')
        .toLowerCase();

function runCommand(
    editor: Editor,
    range: CommandRange,
    command: EditorCommandName,
    value: number | string | null = null,
): void {
    editor.chain().focus().deleteRange(range).run();
    runEditorCommand(editor, command, value);
}

export const COMMAND_ITEMS: CommandItem[] = [
    {
        title: 'نـص عـادي',
        icon: '¶',
        command: ({ editor, range }) => runCommand(editor, range, TOOLBAR_COMMANDS.PARAGRAPH),
    },
    {
        title: 'عـنوان 1',
        icon: 'H1',
        command: ({ editor, range }) => runCommand(editor, range, TOOLBAR_COMMANDS.HEADING, 1),
    },
    {
        title: 'عـنوان 2',
        icon: 'H2',
        command: ({ editor, range }) => runCommand(editor, range, TOOLBAR_COMMANDS.HEADING, 2),
    },
    {
        title: 'قائمة نقطية',
        icon: '•',
        command: ({ editor, range }) => runCommand(editor, range, TOOLBAR_COMMANDS.BULLET_LIST),
    },
    {
        title: 'قائمة رقمية',
        icon: '1.',
        command: ({ editor, range }) => runCommand(editor, range, TOOLBAR_COMMANDS.ORDERED_LIST),
    },
    {
        title: 'اقـتباس',
        icon: '❝',
        command: ({ editor, range }) => runCommand(editor, range, TOOLBAR_COMMANDS.BLOCKQUOTE),
    },
    {
        title: 'فاصل أفقي',
        icon: '―',
        command: ({ editor, range }) => runCommand(editor, range, TOOLBAR_COMMANDS.HORIZONTAL_RULE),
    },
    {
        title: 'حاشية علمية',
        icon: 'ح',
        command: ({ editor, range }) => {
            editor.chain().focus().deleteRange(range).run();
            insertFootnoteMark(editor, { type: FOOTNOTE_TYPES.COMMENT });
        },
    },
    {
        title: 'بيت شعر',
        icon: '═',
        command: ({ editor, range }) => runCommand(editor, range, TOOLBAR_COMMANDS.HERITAGE_POETRY),
    },
    {
        title: 'آية قرآنية',
        icon: '﴿﴾',
        command: ({ editor, range }) => runCommand(editor, range, TOOLBAR_COMMANDS.QURANIC_VERSE),
    },
];

/** Filter the catalogue by the text typed after the slash. */
export function filterCommandItems(query: string): CommandItem[] {
    const normalized = normalizeArabic(query);

    return COMMAND_ITEMS.filter((item) => normalizeArabic(item.title).startsWith(normalized));
}
