<script setup lang="ts">
// ─── Quranic verse insertion modal ──────────────────────────────────────
// Guided form for a verse. The toolbar opens it; the editor surface wires
// the emitted attributes into the quranic verse command.

import { ref } from 'vue';

import EditorModal from '../EditorModal.vue';
import type { QuranicVerseAttributes } from './QuranExtension';

defineProps<{ open?: boolean }>();

const emit = defineEmits<{
    close: [];
    insert: [attributes: QuranicVerseAttributes];
}>();

const verseText = ref('');
const surah = ref('');
const ayah = ref('');

const canInsert = (): boolean => verseText.value.trim() !== '';

const handleInsert = (): void => {
    if (!canInsert()) {
        return;
    }

    emit('insert', {
        text: verseText.value.trim(),
        surah: surah.value.trim(),
        ayah: ayah.value.trim(),
    });

    verseText.value = '';
    surah.value = '';
    ayah.value = '';

    emit('close');
};
</script>

<template>
    <EditorModal :open="open" title="📿 إدراج آية قرآنية" @close="emit('close')">
        <div class="space-y-3">
            <label class="block">
                <span class="mb-1 block text-xs font-bold text-gray-300">نص الآية *</span>
                <textarea
                    v-model="verseText"
                    rows="4"
                    class="w-full resize-y rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-serif text-base text-gray-100 outline-none transition focus:border-blue-500/60"
                    placeholder="أدخل نص الآية الكريمة..."
                ></textarea>
            </label>

            <div class="grid grid-cols-[2fr_1fr] gap-3">
                <label class="block">
                    <span class="mb-1 block text-xs font-bold text-gray-300">السورة</span>
                    <input
                        v-model="surah"
                        type="text"
                        class="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-gray-100 outline-none transition focus:border-blue-500/60"
                        placeholder="اسم السورة"
                    />
                </label>

                <label class="block">
                    <span class="mb-1 block text-xs font-bold text-gray-300">رقم الآية</span>
                    <input
                        v-model="ayah"
                        type="text"
                        class="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-gray-100 outline-none transition focus:border-blue-500/60"
                        placeholder="رقم"
                    />
                </label>
            </div>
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
                class="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                :disabled="!canInsert()"
                @click="handleInsert"
            >
                إدراج
            </button>
        </template>
    </EditorModal>
</template>
