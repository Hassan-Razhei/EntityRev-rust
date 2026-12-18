<script setup lang="ts">
// ─── Footnote editor ─────────────────────────────────────────────────────
// Rich-text editor for one footnote body. A second Tiptap instance edits the
// mark's content_json; saving writes it back through the footnote store.

import StarterKit from '@tiptap/starter-kit';
import { Editor, EditorContent } from '@tiptap/vue-3';
import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';

import { useFootnoteStore } from './footnoteStore';
import { FOOTNOTE_LABELS, FOOTNOTE_TYPE_VALUES, normalizeFootnoteType } from './footnoteTypes';
import FootnoteModal from './FootnoteModal.vue';

const store = useFootnoteStore();
const editor = shallowRef<Editor | null>(null);

onMounted(() => {
    editor.value = new Editor({
        extensions: [StarterKit],
        content: store.activeFootnoteContent,
        editorProps: {
            attributes: {
                class: 'prose prose-sm min-h-[150px] w-full focus:outline-none text-gray-200',
                dir: 'rtl',
            },
        },
    });
});

watch(
    () => store.isOpen,
    (open) => {
        if (!open || !editor.value) {
            return;
        }

        if (store.activeFootnoteContent) {
            editor.value.commands.setContent(store.activeFootnoteContent);
        } else {
            editor.value.commands.clearContent();
        }
    },
);

onBeforeUnmount(() => {
    editor.value?.destroy();
    editor.value = null;
});

const selectType = (type: string): void => {
    store.activeFootnoteType = normalizeFootnoteType(type);
};

const handleSave = (): void => {
    if (!editor.value) {
        return;
    }

    store.saveFootnote(editor.value.getJSON(), store.activeFootnoteType);
};
</script>

<template>
    <FootnoteModal :open="store.isOpen" title="تحرير الحاشية" @close="store.closeEditor">
        <div class="mb-3 flex flex-wrap gap-1.5">
            <button
                v-for="type in FOOTNOTE_TYPE_VALUES"
                :key="type"
                type="button"
                class="rounded-full border px-3 py-1 text-[11px] font-bold transition"
                :class="
                    normalizeFootnoteType(store.activeFootnoteType) === type
                        ? 'border-blue-500 bg-blue-600 text-white'
                        : 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10'
                "
                @click="selectType(type)"
            >
                {{ FOOTNOTE_LABELS[type] }}
            </button>
        </div>

        <div class="rounded-lg border border-white/10 bg-black/25 p-2">
            <EditorContent :editor="editor ?? undefined" />
        </div>

        <template #footer>
            <button
                type="button"
                class="rounded-md px-3 py-1.5 text-xs text-gray-300 transition hover:bg-white/10"
                @click="store.closeEditor"
            >
                إلغاء
            </button>
            <button
                type="button"
                class="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-500"
                @click="handleSave"
            >
                حفظ الحاشية
            </button>
        </template>
    </FootnoteModal>
</template>
