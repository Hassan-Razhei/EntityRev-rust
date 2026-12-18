<script setup lang="ts">
// ─── Empty-line floating menu ────────────────────────────────────────────
// Quick block starters shown on an empty line. The reference's image button
// is replaced by a real upload because no image extension is installed here.

import type { Editor } from '@tiptap/core';
import { FloatingMenu } from '@tiptap/vue-3/menus';
import { ref } from 'vue';

import { insertFileAttachment } from '../nodes/FileNode';
import { uploadFile } from '../drag/uploadFile';
import ToolbarButton from '../toolbar/ToolbarButton.vue';

const props = defineProps<{ editor: Editor }>();

const fileInput = ref<HTMLInputElement | null>(null);
const isUploading = ref(false);
const uploadError = ref('');

const pickFile = (): void => {
    fileInput.value?.click();
};

const onFileChange = async (event: Event): Promise<void> => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (!file) {
        return;
    }

    uploadError.value = '';
    isUploading.value = true;

    try {
        const uploaded = await uploadFile(file);
        insertFileAttachment(props.editor, {
            src: uploaded.url,
            filename: uploaded.name || file.name,
            mime: uploaded.mime ?? file.type,
        });
    } catch (error) {
        uploadError.value = error instanceof Error && error.message ? error.message : 'تعذر رفع الملف.';
    } finally {
        isUploading.value = false;
    }
};
</script>

<template>
    <FloatingMenu
        :editor="editor"
        :options="{ placement: 'bottom-start', offset: 4 }"
        class="flex flex-col gap-1 rounded-lg border border-gray-700 bg-[#1b1b1b] p-1 shadow-2xl"
    >
        <div class="flex items-center gap-0.5">
            <ToolbarButton
                title="عنوان 1"
                :active="editor.isActive('heading', { level: 1 })"
                @click="editor.chain().focus().toggleHeading({ level: 1 }).run()"
            >
                <span class="text-[10px] leading-none">H1</span>
            </ToolbarButton>
            <ToolbarButton
                title="عنوان 2"
                :active="editor.isActive('heading', { level: 2 })"
                @click="editor.chain().focus().toggleHeading({ level: 2 }).run()"
            >
                <span class="text-[10px] leading-none">H2</span>
            </ToolbarButton>
            <ToolbarButton
                title="قائمة نقطية"
                :active="editor.isActive('bulletList')"
                @click="editor.chain().focus().toggleBulletList().run()"
            >
                <span class="text-sm leading-none">•</span>
            </ToolbarButton>
            <ToolbarButton title="إرفاق ملف" :disabled="isUploading" @click="pickFile">
                <span class="text-[10px] leading-none">{{ isUploading ? '…' : '📎' }}</span>
            </ToolbarButton>
        </div>

        <p v-if="uploadError" class="max-w-[220px] px-1 text-[10px] font-bold text-red-400">
            {{ uploadError }}
        </p>

        <input
            ref="fileInput"
            type="file"
            class="hidden"
            accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.docx"
            @change="onFileChange"
        />
    </FloatingMenu>
</template>
