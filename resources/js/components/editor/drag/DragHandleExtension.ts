// ─── Drag handle attributes ───────────────────────────────────────────────
// TypeScript port of the reference DragHandleExtension: marks the block
// types that ProseMirror may drag as a unit.

import { Extension } from '@tiptap/core';

const DRAGGABLE_TYPES = [
    'paragraph',
    'heading',
    'bulletList',
    'orderedList',
    'listItem',
    'blockquote',
    'codeBlock',
] as const;

export const DragHandleExtension = Extension.create({
    name: 'dragHandle',

    addGlobalAttributes() {
        return [
            {
                types: [...DRAGGABLE_TYPES],
                attributes: {
                    'data-drag-handle': {
                        default: null,
                        parseHTML: (element: HTMLElement): string | null => element.getAttribute('data-drag-handle'),
                        renderHTML: (): Record<string, string> => ({ 'data-drag-handle': 'true' }),
                    },
                },
            },
        ];
    },
});
