<script setup lang="ts">
// ─── Insert group ────────────────────────────────────────────────────────
// Attachment insertion. The reference group also offered link, image and
// table; none of those extensions are installed here, so the upload button
// is the working subset (image uploads get a preview in FileComponent).

import { ref } from 'vue';

import { useEditorStore } from '../../../../composables/editorStore';
import { uploadFile } from '../../drag/uploadFile';
import { insertFileAttachment } from '../../nodes/FileNode';
import ToolbarButton from '../ToolbarButton.vue';

const store = useEditorStore();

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

    if (!file || !store.editor) {
        return;
    }

    uploadError.value = '';
    isUploading.value = true;

    try {
        const uploaded = await uploadFile(file);
        insertFileAttachment(store.editor, {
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
    <div class="flex items-center gap-0.5">
        <ToolbarButton title="إرفاق ملف" :disabled="isUploading" @click="pickFile">
            <span class="text-xs leading-none">{{ isUploading ? '…' : '📎' }}</span>
        </ToolbarButton>

        <span v-if="uploadError" class="max-w-[140px] truncate text-[10px] font-bold text-red-400" :title="uploadError">
            {{ uploadError }}
        </span>

        <input
            ref="fileInput"
            type="file"
            class="hidden"
            accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.docx"
            @change="onFileChange"
        />
    </div>
</template>
