// ─── Quranic verse node ────────────────────────────────────────────────────
// TypeScript port of the reference Extensions/Quran/QuranExtension.js. The
// verse text and its surah/ayah reference live as attributes so the node view
// can edit them and the HTML save keeps them.

import { Node, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import { VueNodeViewRenderer } from '@tiptap/vue-3';

import QuranicVerseView from './QuranicVerseView.vue';

export interface QuranicVerseAttributes {
    text?: string;
    surah?: string;
    ayah?: string;
}

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        quranicVerse: {
            /** Insert a Quranic verse with its text and reference. */
            setQuranicVerse: (attributes?: QuranicVerseAttributes) => ReturnType;
        };
    }
}

function textAttribute(name: keyof QuranicVerseAttributes) {
    return {
        default: '',
        parseHTML: (element: HTMLElement): string => element.getAttribute(name) ?? '',
        renderHTML: (attributes: Record<string, unknown>): Record<string, string> => {
            const value = attributes[name];

            return typeof value === 'string' && value !== '' ? { [name]: value } : {};
        },
    };
}

export const QuranicVerse = Node.create({
    name: 'quranicVerse',

    group: 'block',

    content: 'inline*',

    addAttributes() {
        return {
            text: textAttribute('text'),
            surah: textAttribute('surah'),
            ayah: textAttribute('ayah'),
        };
    },

    parseHTML() {
        return [{ tag: 'div[data-type="quranic-verse"]' }];
    },

    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'quranic-verse' }), 0];
    },

    addNodeView() {
        return VueNodeViewRenderer(QuranicVerseView);
    },

    addCommands() {
        return {
            setQuranicVerse:
                (attributes: QuranicVerseAttributes = {}) =>
                ({ commands }) =>
                    commands.insertContent({
                        type: this.name,
                        attrs: attributes,
                    }),
        };
    },
});

/** Insert a Quranic verse through the registered command. */
export function insertQuranicVerse(editor: Editor | null, attributes: QuranicVerseAttributes = {}): boolean {
    if (!editor) {
        return false;
    }

    return editor.chain().focus().setQuranicVerse(attributes).run();
}

export default QuranicVerse;
