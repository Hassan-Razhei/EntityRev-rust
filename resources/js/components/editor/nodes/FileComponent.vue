<script setup lang="ts">
// ─── File attachment view ────────────────────────────────────────────────
// Node view for FileNode: image uploads render as a preview, everything
// else as a downloadable attachment card.

import type { NodeViewProps } from '@tiptap/core';
import { NodeViewWrapper } from '@tiptap/vue-3';
import { computed } from 'vue';

import type { FileAttachmentAttributes } from './FileNode';

defineOptions({ inheritAttrs: false });

const props = defineProps<NodeViewProps>();

const attrs = computed<FileAttachmentAttributes>(() => props.node.attrs as FileAttachmentAttributes);

const src = computed<string | null>(() => attrs.value.src || null);

const filename = computed<string>(() => attrs.value.filename || 'ملف غير معروف');

const isImage = computed<boolean>(() => {
    const mime = attrs.value.mime ?? '';

    if (mime.startsWith('image/')) {
        return true;
    }

    return /\.(png|jpe?g|webp|gif)$/i.test(filename.value);
});
</script>

<template>
    <NodeViewWrapper class="my-3" dir="rtl">
        <figure v-if="isImage && src" class="max-w-sm overflow-hidden rounded-lg border border-white/10 bg-black/25">
            <img :src="src" :alt="filename" class="max-h-64 w-full object-contain" />
            <figcaption
                class="flex items-center justify-between gap-2 border-t border-white/10 px-3 py-1.5 text-[11px] text-gray-400"
            >
                <span class="truncate" :title="filename">{{ filename }}</span>
                <a
                    :href="src"
                    :download="filename"
                    class="shrink-0 font-bold text-blue-400 transition hover:text-blue-300"
                >
                    تحميل ⬇️
                </a>
            </figcaption>
        </figure>

        <div
            v-else
            class="flex max-w-sm items-center gap-3 rounded-lg border border-white/10 bg-black/25 p-3 transition-colors hover:bg-black/40"
        >
            <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-xs font-black text-blue-400"
            >
                FILE
            </div>

            <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium text-gray-100" :title="filename">
                    {{ filename }}
                </p>
                <a
                    v-if="src"
                    :href="src"
                    :download="filename"
                    class="mt-0.5 text-xs text-blue-400 transition hover:text-blue-300 hover:underline"
                >
                    تحميل الملف ⬇️
                </a>
                <span v-else class="mt-0.5 block text-xs text-gray-500">لا يوجد رابط للملف</span>
            </div>
        </div>
    </NodeViewWrapper>
</template>
