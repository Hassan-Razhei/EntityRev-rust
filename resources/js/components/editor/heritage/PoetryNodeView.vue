<script setup lang="ts">
// ─── Poetry node view ────────────────────────────────────────────────────
// Inline editor for a heritage couplet: sadr/ajuz plus poet and source.

import type { NodeViewProps } from '@tiptap/core';
import { NodeViewWrapper } from '@tiptap/vue-3';
import { computed } from 'vue';

const props = defineProps<NodeViewProps>();

interface PoetryAttrs {
    sadr: string;
    ajuz: string;
    poet: string;
    source: string;
}

const attrs = computed<PoetryAttrs>(() => ({
    sadr: String(props.node.attrs.sadr ?? ''),
    ajuz: String(props.node.attrs.ajuz ?? ''),
    poet: String(props.node.attrs.poet ?? ''),
    source: String(props.node.attrs.source ?? ''),
}));

const update = (field: keyof PoetryAttrs, event: Event): void => {
    props.updateAttributes({ [field]: (event.target as HTMLInputElement).value });
};
</script>

<template>
    <NodeViewWrapper class="poetry-node my-4" dir="rtl">
        <div
            class="rounded-xl border-r-4 border-amber-500 bg-gradient-to-br from-amber-50 to-amber-100 p-4 font-serif text-amber-900"
        >
            <div class="flex items-center justify-between gap-3 text-lg leading-8">
                <input
                    :value="attrs.sadr"
                    class="min-w-0 flex-1 border-0 border-b border-amber-400 bg-transparent text-center outline-none placeholder:text-amber-500/60"
                    aria-label="صدر البيت"
                    placeholder="الصدر"
                    @input="update('sadr', $event)"
                />
                <span class="shrink-0 font-bold text-amber-500">***</span>
                <input
                    :value="attrs.ajuz"
                    class="min-w-0 flex-1 border-0 border-b border-amber-400 bg-transparent text-center outline-none placeholder:text-amber-500/60"
                    aria-label="عجز البيت"
                    placeholder="العجز"
                    @input="update('ajuz', $event)"
                />
            </div>

            <div class="mt-3 flex items-center justify-between gap-3 border-t border-amber-400 pt-3 text-sm">
                <input
                    :value="attrs.poet"
                    class="min-w-0 flex-1 border-0 border-b border-amber-400/70 bg-transparent text-center font-semibold outline-none placeholder:text-amber-500/60"
                    aria-label="اسم الشاعر"
                    placeholder="الشاعر"
                    @input="update('poet', $event)"
                />
                <input
                    :value="attrs.source"
                    class="min-w-0 flex-1 border-0 border-b border-amber-400/70 bg-transparent text-center italic outline-none placeholder:text-amber-500/60"
                    aria-label="مصدر البيت"
                    placeholder="المصدر"
                    @input="update('source', $event)"
                />
            </div>

            <button
                type="button"
                class="mt-3 text-xs text-amber-800 underline transition hover:text-amber-950"
                aria-label="حذف البيت"
                @click="props.deleteNode"
            >
                حذف
            </button>
        </div>
    </NodeViewWrapper>
</template>
