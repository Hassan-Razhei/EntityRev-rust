// ─── Footnote store ───────────────────────────────────────────────────────
// Pinia-free port of the reference FootnoteStore: which footnote is open in
// the footnote editor, and the command that writes the edited body back to
// the mark under the captured selection.

import type { Editor, JSONContent } from '@tiptap/core';
import { ref, shallowRef } from 'vue';

import { createStore } from '../../../composables/store';
import { normalizeFootnoteType } from './footnoteTypes';

export interface FootnoteRange {
    from: number;
    to: number;
}

export type FootnoteContentJson = JSONContent | JSONContent[] | null;

/** Plain-text preview of a footnote body (first 50 characters). */
function extractPreview(json: FootnoteContentJson): string {
    if (!json) {
        return '';
    }

    let text = '';

    const traverse = (node: JSONContent): void => {
        if (typeof node.text === 'string') {
            text += `${node.text} `;
        }

        node.content?.forEach(traverse);
    };

    if (Array.isArray(json)) {
        json.forEach(traverse);
    } else {
        traverse(json);
    }

    return text.substring(0, 50) + (text.length > 50 ? '...' : '');
}

function createFootnoteStore() {
    const isOpen = ref(false);
    const activeFootnoteId = ref<string | null>(null);
    const activeFootnoteType = ref('comment');
    const activeFootnoteContent = ref<FootnoteContentJson>(null);
    const activeEditor = shallowRef<Editor | null>(null);
    const activeRange = ref<FootnoteRange | null>(null);

    const openEditor = (
        editor: Editor,
        footnoteId: string,
        initialType?: string | null,
        initialContent?: FootnoteContentJson,
    ): void => {
        activeEditor.value = editor;
        activeFootnoteId.value = footnoteId;
        activeFootnoteType.value = normalizeFootnoteType(initialType);
        activeFootnoteContent.value = initialContent ?? null;

        // The click that opened the editor is assumed to be on (or next to)
        // the mark, so the current selection is the range to restore on save.
        const { from, to } = editor.state.selection;
        activeRange.value = { from, to };

        isOpen.value = true;
    };

    const closeEditor = (): void => {
        isOpen.value = false;
        activeFootnoteId.value = null;
        activeEditor.value = null;
        activeRange.value = null;
    };

    const saveFootnote = (contentJson: JSONContent, type?: string): void => {
        const editor = activeEditor.value;
        const footnoteId = activeFootnoteId.value;

        if (!editor || !footnoteId) {
            return;
        }

        let chain = editor.chain().focus();

        if (activeRange.value) {
            chain = chain.setTextSelection(activeRange.value);
        }

        chain
            .extendMarkRange('scientificFootnote')
            .updateAttributes('scientificFootnote', {
                id: footnoteId,
                type: normalizeFootnoteType(type ?? activeFootnoteType.value),
                content_json: contentJson,
                preview: extractPreview(contentJson),
            })
            .run();

        closeEditor();
    };

    return createStore({
        isOpen,
        activeFootnoteId,
        activeFootnoteType,
        activeFootnoteContent,
        activeEditor,
        activeRange,
        openEditor,
        closeEditor,
        saveFootnote,
    });
}

export type FootnoteStore = ReturnType<typeof createFootnoteStore>;

let footnoteStore: FootnoteStore | null = null;

/** The single footnote store shared by the editor and its modals. */
export function useFootnoteStore(): FootnoteStore {
    if (!footnoteStore) {
        footnoteStore = createFootnoteStore();
    }

    return footnoteStore;
}
