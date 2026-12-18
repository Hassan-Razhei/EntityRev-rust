<script setup lang="ts">
// ─── Poetry insertion modal ─────────────────────────────────────────────
// Guided form for a couplet. The toolbar opens it; the editor surface wires
// the emitted attributes into the heritage poetry command.

import { ref } from 'vue';

import EditorModal from '../EditorModal.vue';
import type { PoetryAttributes } from './PoetryExtension';

defineProps<{ open?: boolean }>();

const emit = defineEmits<{
    close: [];
    insert: [attributes: PoetryAttributes];
}>();

const sadr = ref('');
const ajuz = ref('');
const poet = ref('');
const source = ref('');

const canInsert = (): boolean => sadr.value.trim() !== '' && ajuz.value.trim() !== '';

const handleInsert = (): void => {
    if (!canInsert()) {
        return;
    }

    emit('insert', {
        sadr: sadr.value.trim(),
        ajuz: ajuz.value.trim(),
        poet: poet.value.trim(),
        source: source.value.trim(),
    });

    sadr.value = '';
    ajuz.value = '';
    poet.value = '';
    source.value = '';

    emit('close');
};
</script>

<template>
    <EditorModal :open="open" title="📖 إدراج بيت شعر" @close="emit('close')">
        <div class="space-y-3">
            <label class="block">
                <span class="mb-1 block text-xs font-bold text-gray-300">الصدر *</span>
                <input
                    v-model="sadr"
                    type="text"
                    class="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-serif text-sm text-gray-100 outline-none transition focus:border-amber-500/60"
                    placeholder="أدخل صدر البيت..."
                />
            </label>

            <label class="block">
                <span class="mb-1 block text-xs font-bold text-gray-300">العجز *</span>
                <input
                    v-model="ajuz"
                    type="text"
                    class="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-serif text-sm text-gray-100 outline-none transition focus:border-amber-500/60"
                    placeholder="أدخل عجز البيت..."
                />
            </label>

            <label class="block">
                <span class="mb-1 block text-xs font-bold text-gray-300">الشاعر</span>
                <input
                    v-model="poet"
                    type="text"
                    class="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-gray-100 outline-none transition focus:border-amber-500/60"
                    placeholder="اسم الشاعر (اختياري)"
                />
            </label>

            <label class="block">
                <span class="mb-1 block text-xs font-bold text-gray-300">المصدر</span>
                <input
                    v-model="source"
                    type="text"
                    class="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-gray-100 outline-none transition focus:border-amber-500/60"
                    placeholder="مصدر البيت (اختياري)"
                />
            </label>
        </div>

        <template #footer>
            <button
                type="button"
                class="rounded-md px-3 py-1.5 text-xs text-gray-300 transition hover:bg-white/10"
                @click="emit('close')"
            >
                إلغاء
            </button>
            <button
                type="button"
                class="rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                :disabled="!canInsert()"
                @click="handleInsert"
            >
                إدراج
            </button>
        </template>
    </EditorModal>
</template>
