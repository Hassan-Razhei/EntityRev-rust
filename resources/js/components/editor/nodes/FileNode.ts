// ─── File attachment node ─────────────────────────────────────────────────
// TypeScript port of the reference Nodes/File/FileNode.js. The node renders
// through FileComponent and round-trips its attributes through HTML so an
// attachment survives save and reload.

import { Node, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import { VueNodeViewRenderer } from '@tiptap/vue-3';

import FileComponent from './FileComponent.vue';

export interface FileAttachmentAttributes {
    src: string;
    filename?: string;
    mime?: string | null;
}

const FileNode = Node.create({
    name: 'fileAttachment',

    group: 'block',

    atom: true,

    draggable: true,

    addAttributes() {
        return {
            src: {
                default: null,
            },
            filename: {
                default: 'ملف غير معروف',
            },
            mime: {
                default: null,
            },
        };
    },

    parseHTML() {
        return [{ tag: 'file-attachment' }];
    },

    renderHTML({ HTMLAttributes }) {
        return ['file-attachment', mergeAttributes(HTMLAttributes)];
    },

    addNodeView() {
        return VueNodeViewRenderer(FileComponent);
    },
});

/** Insert or update an attachment at the selection. */
export function insertFileAttachment(editor: Editor, attributes: FileAttachmentAttributes): boolean {
    return editor.chain().focus().insertContent({ type: 'fileAttachment', attrs: attributes }).run();
}

export default FileNode;
