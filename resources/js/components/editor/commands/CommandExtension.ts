// ─── Slash command extension ──────────────────────────────────────────────
// Local replacement for the reference @tiptap/suggestion plugin (not part of
// the installed dependency set). It tracks a "/" trigger in the current text
// block, drives the Vue command list and routes arrow/enter/escape keys.

import { Extension } from '@tiptap/core';
import type { EditorState } from '@tiptap/pm/state';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

import { useCommandMenu, type CommandMenuRect } from './commandMenu';
import { filterCommandItems, type CommandItem } from './SuggestionUtils';

interface CommandSuggestionState {
    active: boolean;
    from: number;
    to: number;
    query: string;
    items: CommandItem[];
}

const INACTIVE: CommandSuggestionState = {
    active: false,
    from: 0,
    to: 0,
    query: '',
    items: [],
};

const CommandPluginKey = new PluginKey<CommandSuggestionState>('commandMenu');

function selectionRect(view: EditorView, from: number, to: number): CommandMenuRect | null {
    try {
        const start = view.coordsAtPos(from);
        const end = view.coordsAtPos(to);
        const left = Math.min(start.left, end.left);
        const right = Math.max(start.right, end.right);
        const top = Math.min(start.top, end.top);
        const bottom = Math.max(start.bottom, end.bottom);

        return { left, right, top, bottom, width: right - left, height: bottom - top };
    } catch {
        return null;
    }
}

function computeState(state: EditorState): CommandSuggestionState {
    const selection = state.selection;

    if (!(selection instanceof TextSelection) || !selection.empty) {
        return INACTIVE;
    }

    const $from = selection.$from;

    if (!$from.parent.isTextblock || $from.parent.type.name === 'codeBlock') {
        return INACTIVE;
    }

    const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\n', '\uFFFC');
    const match = /(?:^|\s)\/([^\s/]*)$/.exec(textBefore);

    if (!match) {
        return INACTIVE;
    }

    const query = match[1] ?? '';
    const to = $from.pos;
    const from = to - (query.length + 1);

    return {
        active: true,
        from,
        to,
        query,
        items: filterCommandItems(query),
    };
}

export const CommandExtension = Extension.create({
    name: 'commandExtension',

    addProseMirrorPlugins() {
        const editor = this.editor;
        const menu = useCommandMenu();

        return [
            new Plugin<CommandSuggestionState>({
                key: CommandPluginKey,

                state: {
                    init: (_config, state) => computeState(state),
                    apply: (_tr, _previous, _oldState, newState) => computeState(newState),
                },

                view: () => ({
                    update: (view, previousState) => {
                        const next = CommandPluginKey.getState(view.state);
                        const previous = CommandPluginKey.getState(previousState);

                        if (!next?.active) {
                            if (previous?.active) {
                                menu.close();
                            }

                            return;
                        }

                        const payload = {
                            items: next.items,
                            query: next.query,
                            range: { from: next.from, to: next.to },
                            rect: selectionRect(view, next.from, next.to),
                        };

                        if (previous?.active) {
                            menu.update(payload);
                        } else {
                            menu.open({ editor, ...payload });
                        }
                    },

                    destroy: () => menu.close(),
                }),

                props: {
                    handleKeyDown: (_view, event) => {
                        const state = CommandPluginKey.getState(_view.state);

                        if (!state?.active || !menu.isOpen || event.isComposing) {
                            return false;
                        }

                        switch (event.key) {
                            case 'ArrowDown':
                                menu.move(1);
                                return true;
                            case 'ArrowUp':
                                menu.move(-1);
                                return true;
                            case 'Enter':
                                if (menu.items.length === 0) {
                                    menu.close();
                                    return false;
                                }

                                menu.select();
                                return true;
                            case 'Escape':
                                menu.close();
                                return true;
                            default:
                                return false;
                        }
                    },

                    decorations: (state) => {
                        const suggestion = CommandPluginKey.getState(state);

                        if (!suggestion?.active) {
                            return null;
                        }

                        return DecorationSet.create(state.doc, [
                            Decoration.inline(suggestion.from, suggestion.to, {
                                class: 'slash-command-query',
                            }),
                        ]);
                    },
                },
            }),
        ];
    },

    addKeyboardShortcuts() {
        return {
            'Alt-/': () => {
                this.editor.commands.insertContent('/');

                return true;
            },
        };
    },
});
