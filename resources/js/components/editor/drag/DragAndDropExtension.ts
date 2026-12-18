// ─── Drag & drop uploads ───────────────────────────────────────────────────
// TypeScript port of the reference DragAndDropExtension: dropped or pasted
// files are uploaded to the studio endpoint and inserted as file nodes.
// Images are stored as attachments too; FileComponent renders their preview.

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

import { uploadFile, type UploadedFile } from './uploadFile';

/** Window event carrying upload failures to the studio shell. */
export const EDITOR_UPLOAD_ERROR_EVENT = 'editor:upload-error';

function dispatchUploadError(message: string): void {
    if (typeof window === 'undefined') {
        return;
    }

    window.dispatchEvent(
        new CustomEvent(EDITOR_UPLOAD_ERROR_EVENT, {
            detail: { message },
        }),
    );
}

function insertUploadedFile(view: EditorView, file: File, uploaded: UploadedFile, position?: number): void {
    const nodeType = view.state.schema.nodes.fileAttachment;

    if (!nodeType) {
        dispatchUploadError('نوع الملف غير مدعوم في المحرر.');

        return;
    }

    const pos = Math.max(0, Math.min(position ?? view.state.selection.from, view.state.doc.content.size));
    const $pos = view.state.doc.resolve(pos);

    // A drop can land inside a text block, where a block node is invalid:
    // insert after that block instead.
    const insertPos = $pos.parent.isTextblock ? $pos.after() : pos;
    const node = nodeType.create({
        src: uploaded.url,
        filename: uploaded.name || file.name,
        mime: uploaded.mime ?? file.type,
    });

    view.dispatch(view.state.tr.insert(insertPos, node));
}

async function uploadAndInsert(view: EditorView, file: File, position?: number): Promise<void> {
    try {
        const uploaded = await uploadFile(file);
        insertUploadedFile(view, file, uploaded, position);
    } catch (error) {
        dispatchUploadError(error instanceof Error && error.message ? error.message : 'تعذر رفع الملف.');
    }
}

export const DragAndDrop = Extension.create({
    name: 'dragAndDrop',

    addProseMirrorPlugins() {
        return [
            new Plugin({
                key: new PluginKey('dragAndDrop'),
                props: {
                    handleDrop(view, event, _slice, moved) {
                        const file = event.dataTransfer?.files?.[0];

                        if (moved || !file) {
                            return false;
                        }

                        const coordinates = view.posAtCoords({ left: event.clientX, top: event.clientY });
                        event.preventDefault();
                        void uploadAndInsert(view, file, coordinates?.pos ?? view.state.selection.from);

                        return true;
                    },
                    handlePaste(view, event) {
                        const file = event.clipboardData?.files?.[0];

                        if (!file) {
                            return false;
                        }

                        event.preventDefault();
                        void uploadAndInsert(view, file, view.state.selection.from);

                        return true;
                    },
                },
            }),
        ];
    },
});
