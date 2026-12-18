<script setup lang="ts">
// ─── Selection bubble menu ───────────────────────────────────────────────
// Context menu over a text selection. Only marks registered in this editor
// are offered (underline/highlight are not part of the MVP set).

import type { Editor } from '@tiptap/core';
import { BubbleMenu } from '@tiptap/vue-3/menus';

import ToolbarButton from '../toolbar/ToolbarButton.vue';
import { currentFootnote } from '../footnotes/FootnoteExtension';
import { useFootnoteStore } from '../footnotes/footnoteStore';

const props = defineProps<{ editor: Editor }>();

const footnoteStore = useFootnoteStore();

const editFootnote = (): void => {
    const footnote = currentFootnote(props.editor);

    if (!footnote || typeof footnote.id !== 'string') {
        return;
    }

    footnoteStore.openEditor(props.editor, footnote.id, footnote.type, footnote.content_json ?? null);
};
</script>

<template>
    <BubbleMenu
        :editor="editor"
        :options="{ placement: 'top', offset: 8 }"
        class="flex items-center gap-0.5 rounded-lg border border-gray-700 bg-[#1b1b1b] p-1 shadow-2xl"
    >
        <ToolbarButton
            title="عريض"
            :active="editor.isActive('bold')"
            @click="editor.chain().focus().toggleBold().run()"
        >
            <span class="font-black leading-none">B</span>
        </ToolbarButton>

        <ToolbarButton
            title="مائل"
            :active="editor.isActive('italic')"
            @click="editor.chain().focus().toggleItalic().run()"
        >
            <span class="font-serif leading-none italic">I</span>
        </ToolbarButton>

        <ToolbarButton
            title="شطب"
            :active="editor.isActive('strike')"
            @click="editor.chain().focus().toggleStrike().run()"
        >
            <span class="leading-none line-through">S</span>
        </ToolbarButton>

        <ToolbarButton
            title="كود مضمّن"
            :active="editor.isActive('code')"
            @click="editor.chain().focus().toggleCode().run()"
        >
            <span class="font-mono text-[10px] leading-none">&lt;/&gt;</span>
        </ToolbarButton>

        <template v-if="editor.isActive('scientificFootnote')">
            <div class="mx-0.5 h-4 w-px bg-gray-700" />
            <ToolbarButton title="تحرير الحاشية" active @click="editFootnote">
                <span class="font-serif text-[11px] leading-none">ح</span>
            </ToolbarButton>
        </template>
    </BubbleMenu>
</template>
