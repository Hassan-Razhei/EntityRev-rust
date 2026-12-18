<script setup lang="ts">
// ─── Editor surface ────────────────────────────────────────────────────────
// Port of the reference Core/TiptapEditor.vue: the Tiptap instance, the
// structure-aware extensions, segment-link navigation, the footnote, file,
// drag & drop, slash-command and menu extensions, plus the heritage poetry
// and Quranic verse nodes and the heritage/export dialogs.

import { Extension, type JSONContent } from '@tiptap/core';
import type { Level } from '@tiptap/extension-heading';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import type { EditorView } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import { EditorContent, useEditor, type Editor } from '@tiptap/vue-3';
import { onBeforeUnmount, watch } from 'vue';

import { useEditorStore } from '../../composables/editorStore';
import { useMediaStore } from '../../composables/mediaStore';
import CommandList from './commands/CommandList.vue';
import { CommandExtension } from './commands/CommandExtension';
import { DragAndDrop } from './drag/DragAndDropExtension';
import { DragHandleExtension } from './drag/DragHandleExtension';
import DragHandleMenu from './drag/DragHandleMenu.vue';
import { useEditorPanels } from './editorPanels';
import ExportModal from './export/ExportModal.vue';
import ScientificFootnote from './footnotes/FootnoteExtension';
import { useFootnoteStore } from './footnotes/footnoteStore';
import HeritagePoetry, { insertPoetry } from './heritage/PoetryExtension';
import PoetryModal from './heritage/PoetryModal.vue';
import QuranicVerse, { insertQuranicVerse } from './heritage/QuranExtension';
import QuranicVerseModal from './heritage/QuranicVerseModal.vue';
import EditorBubbleMenu from './menus/EditorBubbleMenu.vue';
import EditorFloatingMenu from './menus/EditorFloatingMenu.vue';
import FileNode from './nodes/FileNode';
import { SegmentLink } from './segmentLink';
import { CustomHeading, CustomParagraph } from './structureExtensions';

/** Metadata the backend attaches to structure markers. */
export interface MarkerMetadata {
    id?: string | null;
    nodeId?: string | null;
    'data-id'?: string | null;
    level?: Level;
    time?: number | string | null;
    contentHash?: string | null;
    'data-content-hash'?: string | null;
}

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        contentNodeCommands: {
            /** Insert a heading followed by an empty paragraph. */
            insertStructureNode: (type: string, title: string, level: Level) => ReturnType;
            /** Insert a structure marker heading followed by an empty paragraph. */
            insertMarkerNode: (type: string, title: string, metadata?: MarkerMetadata) => ReturnType;
        };
    }
}

const ContentNodeCommands = Extension.create({
    name: 'contentNodeCommands',

    addCommands() {
        return {
            insertStructureNode:
                (_type: string, title: string, level: Level) =>
                ({ commands }) =>
                    commands.insertContent([
                        {
                            type: 'heading',
                            attrs: { level },
                            content: [{ type: 'text', text: title }],
                        },
                        { type: 'paragraph' },
                    ]),
            insertMarkerNode:
                (type: string, title: string, metadata: MarkerMetadata = {}) =>
                ({ commands }) => {
                    // Header signature:
                    // <h4 class="structure-marker" data-segment-link="true" ...>TITLE:</h4>
                    const nodeId = metadata.id || metadata.nodeId || metadata['data-id'] || null;

                    const nodes: JSONContent[] = [
                        {
                            type: 'heading',
                            attrs: {
                                level: metadata.level ?? 4,
                                class: 'structure-marker',
                                'data-id': nodeId,
                                'data-segment-link': 'true',
                                'data-type': type,
                                'data-start-time': metadata.time ?? 0,
                                'data-content-hash': metadata.contentHash || metadata['data-content-hash'] || null,
                            },
                            content: [
                                {
                                    type: 'text',
                                    text: `${title}:`,
                                    ...(nodeId
                                        ? {
                                              marks: [
                                                  {
                                                      type: 'segmentLink',
                                                      attrs: {
                                                          segmentId: nodeId,
                                                          startTime: metadata.time ?? 0,
                                                          title,
                                                      },
                                                  },
                                              ],
                                          }
                                        : {}),
                                },
                            ],
                        },
                        { type: 'paragraph' },
                    ];

                    return commands.insertContent(nodes);
                },
        };
    },
});

const props = withDefaults(
    defineProps<{
        modelValue?: string;
        editable?: boolean;
    }>(),
    {
        modelValue: '',
        editable: true,
    },
);

const emit = defineEmits<{
    'update:modelValue': [value: string];
    navigate: [segmentId: string];
}>();

const store = useEditorStore();
const mediaStore = useMediaStore();
const footnoteStore = useFootnoteStore();
const { activePanel, close: closePanel } = useEditorPanels();

let lastEmittedHtml = '';

const editor = useEditor({
    content: props.modelValue,
    editable: props.editable,
    extensions: [
        StarterKit.configure({
            heading: false,
            paragraph: false,
        }),
        CustomHeading.configure({
            levels: [1, 2, 3, 4, 5, 6],
        }),
        CustomParagraph,
        TextAlign.configure({
            types: ['heading', 'paragraph'],
            alignments: ['left', 'center', 'right', 'justify'],
            defaultAlignment: 'right',
        }),
        Placeholder.configure({
            placeholder: 'ابدأ الكتابة هنا...',
        }),
        SegmentLink,
        ScientificFootnote,
        HeritagePoetry,
        QuranicVerse,
        FileNode,
        DragAndDrop,
        DragHandleExtension,
        CommandExtension,
        ContentNodeCommands,
    ],
    editorProps: {
        attributes: {
            class: 'prose prose-lg max-w-none focus:outline-none min-h-[400px] p-6',
            dir: 'rtl',
        },
        handleClick: (view: EditorView, pos: number, event: MouseEvent): boolean => {
            const target = event.target;

            if (!(target instanceof HTMLElement)) {
                return false;
            }

            const markAtClick = (name: string) => {
                const node = view.state.doc.nodeAt(pos);

                return (
                    node?.marks.find((candidate) => candidate.type.name === name) ??
                    view.state.selection.$from.marks().find((candidate) => candidate.type.name === name)
                );
            };

            if (target.closest('.segment-link')) {
                const mark = markAtClick('segmentLink');

                if (!mark || mark.attrs.startTime === null || mark.attrs.startTime === undefined) {
                    return false;
                }

                const startTime = Number.parseFloat(String(mark.attrs.startTime));

                if (!Number.isFinite(startTime)) {
                    return false;
                }

                mediaStore.requestSeek(startTime);

                const segmentId: unknown = mark.attrs.segmentId;

                if (typeof segmentId === 'string' && segmentId !== '') {
                    emit('navigate', segmentId);
                }

                return true;
            }

            if (target.closest('.scientific-footnote')) {
                const mark = markAtClick('scientificFootnote');
                const instance = editor.value;
                const footnoteId: unknown = mark?.attrs.id;

                if (!mark || !instance || typeof footnoteId !== 'string' || footnoteId === '') {
                    return false;
                }

                footnoteStore.openEditor(instance, footnoteId, mark.attrs.type, mark.attrs.content_json ?? null);

                return true;
            }

            return false;
        },
    },
    onUpdate: ({ editor: instance }) => {
        const html = instance.getHTML();
        lastEmittedHtml = html;
        emit('update:modelValue', html);
    },
    onCreate: ({ editor: instance }) => {
        store.setEditor(instance as Editor);
    },
});

watch(
    () => props.modelValue,
    (value) => {
        const instance = editor.value;

        if (!instance) {
            return;
        }

        const next = value ?? '';

        if (next === lastEmittedHtml) {
            return;
        }

        instance.commands.setContent(next, { emitUpdate: false });
        lastEmittedHtml = next;
    },
);

watch(
    () => props.editable,
    (value) => {
        editor.value?.setEditable(value);
    },
);

onBeforeUnmount(() => {
    store.setEditor(null);
});
</script>

<template>
    <div class="tiptap-surface" dir="rtl">
        <EditorContent :editor="editor" />

        <template v-if="editor">
            <EditorBubbleMenu :editor="editor" />
            <EditorFloatingMenu :editor="editor" />
            <CommandList />
            <DragHandleMenu :editor="editor" />
        </template>

        <PoetryModal
            :open="activePanel === 'poetry'"
            @close="closePanel"
            @insert="(attributes) => insertPoetry(store.editor, attributes)"
        />
        <QuranicVerseModal
            :open="activePanel === 'quran'"
            @close="closePanel"
            @insert="(attributes) => insertQuranicVerse(store.editor, attributes)"
        />
        <ExportModal :open="activePanel === 'export'" @close="closePanel" />
    </div>
</template>

<style scoped>
/* Content rendered inside ProseMirror cannot be styled from the template. */
:deep(.ProseMirror p.is-editor-empty:first-child::before) {
    content: attr(data-placeholder);
    float: right;
    color: #adb5bd;
    pointer-events: none;
    height: 0;
}

:deep(.structure-marker) {
    color: #2563eb;
    border-bottom: 1px dotted rgba(37, 99, 235, 0.2);
    display: block;
    width: 100%;
}

:deep(.structure-marker:hover) {
    color: #1d4ed8;
    border-bottom: 1px solid #2563eb;
}

:deep(.slash-command-query) {
    border-radius: 3px;
    background: rgba(16, 185, 129, 0.18);
}
</style>
