// ─── Slash menu store ─────────────────────────────────────────────────────
// Reactive bridge between the ProseMirror suggestion plugin and the Vue
// command list. Replaces the reference tippy.js popup with an in-app fixed
// panel, so no popup dependency is needed.

import type { Editor } from '@tiptap/core';
import { ref, shallowRef } from 'vue';

import { createStore } from '../../../composables/store';
import type { CommandItem, CommandRange } from './SuggestionUtils';

/** The caret rectangle in viewport coordinates. */
export interface CommandMenuRect {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
}

interface CommandMenuPayload {
    items: CommandItem[];
    query: string;
    range: CommandRange;
    rect: CommandMenuRect | null;
}

interface OpenCommandMenuPayload extends CommandMenuPayload {
    editor: Editor;
}

function createCommandMenu() {
    const isOpen = ref(false);
    const items = shallowRef<CommandItem[]>([]);
    const query = ref('');
    const selectedIndex = ref(0);
    const range = ref<CommandRange | null>(null);
    const rect = ref<CommandMenuRect | null>(null);

    let editor: Editor | null = null;

    const open = (payload: OpenCommandMenuPayload): void => {
        editor = payload.editor;
        items.value = payload.items;
        query.value = payload.query;
        range.value = payload.range;
        rect.value = payload.rect;
        selectedIndex.value = 0;
        isOpen.value = true;
    };

    const update = (payload: CommandMenuPayload): void => {
        const changed =
            items.value.length !== payload.items.length ||
            items.value.some((item, index) => item.title !== payload.items[index]?.title);

        items.value = payload.items;
        query.value = payload.query;
        range.value = payload.range;
        rect.value = payload.rect;

        if (changed) {
            selectedIndex.value = 0;
        }
    };

    const close = (): void => {
        isOpen.value = false;
        items.value = [];
        query.value = '';
        range.value = null;
        rect.value = null;
        selectedIndex.value = 0;
        editor = null;
    };

    const move = (delta: number): void => {
        if (items.value.length === 0) {
            return;
        }

        selectedIndex.value = (selectedIndex.value + delta + items.value.length) % items.value.length;
    };

    const select = (index: number = selectedIndex.value): void => {
        const item = items.value[index];
        const currentRange = range.value;
        const currentEditor = editor;

        if (!item || !currentRange || !currentEditor) {
            return;
        }

        // Close first: the command dispatches a transaction that would
        // otherwise re-open the menu from the suggestion plugin.
        close();
        item.command({ editor: currentEditor, range: currentRange });
    };

    return createStore({
        isOpen,
        items,
        query,
        selectedIndex,
        range,
        rect,
        open,
        update,
        close,
        move,
        select,
    });
}

export type CommandMenu = ReturnType<typeof createCommandMenu>;

let commandMenu: CommandMenu | null = null;

/** The single slash-menu store shared by the extension and its Vue list. */
export function useCommandMenu(): CommandMenu {
    if (!commandMenu) {
        commandMenu = createCommandMenu();
    }

    return commandMenu;
}
