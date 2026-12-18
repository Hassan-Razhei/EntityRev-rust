<script setup lang="ts">
// ─── Quranic verse node view ─────────────────────────────────────────────
// Inline editor for one verse: the text plus its surah/ayah reference.

import type { NodeViewProps } from '@tiptap/core';
import { NodeViewWrapper } from '@tiptap/vue-3';
import { computed } from 'vue';

const props = defineProps<NodeViewProps>();

interface QuranAttrs {
    text: string;
    surah: string;
    ayah: string;
}

const attrs = computed<QuranAttrs>(() => ({
    text: String(props.node.attrs.text ?? ''),
    surah: String(props.node.attrs.surah ?? ''),
    ayah: String(props.node.attrs.ayah ?? ''),
}));

const update = (field: keyof QuranAttrs, event: Event): void => {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement;
    props.updateAttributes({ [field]: target.value });
};
</script>

<template>
    <NodeViewWrapper class="quranic-verse-node my-4" dir="rtl">
        <div
            class="flex items-start gap-3 rounded-xl border-r-4 border-blue-500 bg-gradient-to-br from-blue-50 to-blue-100 p-4"
        >
            <div class="shrink-0 text-2xl" aria-hidden="true">📿</div>

            <div class="min-w-0 flex-1">
                <textarea
                    :value="attrs.text"
                    class="mb-3 w-full resize-y border-0 border-b border-blue-300 bg-transparent text-center font-serif text-2xl leading-loose text-blue-900 outline-none placeholder:text-blue-400/60"
                    rows="3"
                    aria-label="نص الآية"
                    placeholder="نص الآية..."
                    @input="update('text', $event)"
                ></textarea>

                <div
                    class="flex items-center justify-center gap-3 border-t border-blue-300 pt-2 text-sm font-semibold text-blue-800"
                >
                    <input
                        :value="attrs.surah"
                        class="w-[45%] border-0 border-b border-blue-300 bg-transparent text-center outline-none placeholder:text-blue-400/60"
                        aria-label="اسم السورة"
                        placeholder="السورة"
                        @input="update('surah', $event)"
                    />
                    <input
                        :value="attrs.ayah"
                        class="w-[45%] border-0 border-b border-blue-300 bg-transparent text-center outline-none placeholder:text-blue-400/60"
                        aria-label="رقم الآية"
                        placeholder="رقم الآية"
                        @input="update('ayah', $event)"
                    />
                </div>

                <button
                    type="button"
                    class="mt-3 text-xs text-blue-800 underline transition hover:text-blue-950"
                    aria-label="حذف الآية"
                    @click="props.deleteNode"
                >
                    حذف
                </button>
            </div>
        </div>
    </NodeViewWrapper>
</template>
