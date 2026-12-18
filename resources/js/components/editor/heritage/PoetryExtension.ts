// ─── Heritage poetry node ─────────────────────────────────────────────────
// TypeScript port of the reference Extensions/Poetry/PoetryExtension.js. The
// node owns the verses as attributes so the poetry view can edit them inline
// and the attributes round-trip through the HTML save contract.

import { Node, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import { VueNodeViewRenderer } from '@tiptap/vue-3';

import PoetryNodeView from './PoetryNodeView.vue';

export interface PoetryAttributes {
    sadr?: string;
    ajuz?: string;
    poet?: string;
    source?: string;
}

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        heritagePoetry: {
            /** Insert a poetry couplet with its verses and attribution. */
            setPoetry: (attributes?: PoetryAttributes) => ReturnType;
        };
    }
}

function textAttribute(name: keyof PoetryAttributes) {
    return {
        default: '',
        parseHTML: (element: HTMLElement): string => element.getAttribute(name) ?? '',
        renderHTML: (attributes: Record<string, unknown>): Record<string, string> => {
            const value = attributes[name];

            return typeof value === 'string' && value !== '' ? { [name]: value } : {};
        },
    };
}

export const HeritagePoetry = Node.create({
    name: 'heritagePoetry',

    group: 'block',

    content: 'inline*',

    addAttributes() {
        return {
            sadr: textAttribute('sadr'),
            ajuz: textAttribute('ajuz'),
            poet: textAttribute('poet'),
            source: textAttribute('source'),
        };
    },

    parseHTML() {
        return [{ tag: 'div[data-type="heritage-poetry"]' }];
    },

    renderHTML({ HTMLAttributes }) {
        return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'heritage-poetry' }), 0];
    },

    addNodeView() {
        return VueNodeViewRenderer(PoetryNodeView);
    },

    addCommands() {
        return {
            setPoetry:
                (attributes: PoetryAttributes = {}) =>
                ({ commands }) =>
                    commands.insertContent({
                        type: this.name,
                        attrs: attributes,
                    }),
        };
    },
});

/** Insert a poetry couplet through the registered command. */
export function insertPoetry(editor: Editor | null, attributes: PoetryAttributes = {}): boolean {
    if (!editor) {
        return false;
    }

    return editor.chain().focus().setPoetry(attributes).run();
}

export default HeritagePoetry;
