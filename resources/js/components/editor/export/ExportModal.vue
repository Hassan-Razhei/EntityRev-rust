<script setup lang="ts">
// ─── Export modal ───────────────────────────────────────────────────────
// Port of the reference UI/Modals/ExportModal.vue: pick a format and what to
// include, preview the generated file, then download it. The content comes
// from the live editor snapshot, never from stale page props.

import { computed, ref, watch } from 'vue';

import { useEditorStore } from '../../../composables/editorStore';
import EditorModal from '../EditorModal.vue';
import { buildExport, downloadExport, type ExportResult } from './exportContent';
import { EXPORT_FORMATS, EXPORT_FORMAT_LABELS, type ExportFormat } from './exportFormats';

const props = defineProps<{ open?: boolean }>();

const emit = defineEmits<{ close: [] }>();

const store = useEditorStore();

const selectedFormat = ref<ExportFormat>(EXPORT_FORMATS.HTML);
const includeFootnotes = ref(true);
const includeImages = ref(true);
const preview = ref<ExportResult | null>(null);

const formats = Object.values(EXPORT_FORMATS).map((format) => ({
    value: format,
    label: EXPORT_FORMAT_LABELS[format],
}));

const fileName = computed<string>(() => {
    const title = store.documentTitle
        .trim()
        .replace(/[\\/:*?"<>|]+/g, '-')
        .replace(/\s+/g, ' ')
        .slice(0, 80);

    return `${title || 'مستند'}.${preview.value?.extension ?? 'txt'}`;
});

const refreshPreview = (): void => {
    if (!props.open) {
        return;
    }

    preview.value = buildExport(store.snapshotEditor(), selectedFormat.value, {
        includeFootnotes: includeFootnotes.value,
        includeImages: includeImages.value,
    });
};

watch(() => [props.open, selectedFormat.value, includeFootnotes.value, includeImages.value] as const, refreshPreview, {
    immediate: true,
});

const handleExport = (): void => {
    refreshPreview();

    if (!preview.value) {
        return;
    }

    downloadExport(preview.value, fileName.value.replace(/\.[^.]+$/, ''));
    emit('close');
};
</script>

<template>
    <EditorModal :open="open" title="تصدير المستند" max-width="max-w-xl" @close="emit('close')">
        <div class="space-y-3">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label class="block">
                    <span class="mb-1 block text-xs font-bold text-gray-300">صيغة التصدير</span>
                    <select
                        v-model="selectedFormat"
                        class="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-gray-100 outline-none transition focus:border-blue-500/60"
                    >
                        <option v-for="format in formats" :key="format.value" :value="format.value">
                            {{ format.label }}
                        </option>
                    </select>
                </label>

                <div class="flex flex-col justify-end gap-1.5 text-xs text-gray-300">
                    <label class="flex items-center gap-2" :class="{ 'opacity-40': selectedFormat === 'text' }">
                        <input
                            v-model="includeFootnotes"
                            type="checkbox"
                            class="h-4 w-4 accent-blue-500"
                            :disabled="selectedFormat === 'text'"
                        />
                        <span>تضمين الحواشي</span>
                    </label>
                    <label class="flex items-center gap-2" :class="{ 'opacity-40': selectedFormat !== 'html' }">
                        <input
                            v-model="includeImages"
                            type="checkbox"
                            class="h-4 w-4 accent-blue-500"
                            :disabled="selectedFormat !== 'html'"
                        />
                        <span>تضمين الصور</span>
                    </label>
                </div>
            </div>

            <div>
                <span class="mb-1 block text-xs font-bold text-gray-300">معاينة ({{ fileName }})</span>
                <pre
                    class="max-h-52 overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 text-left text-[10px] leading-relaxed text-gray-400"
                    dir="ltr"
                    >{{ preview?.content || 'لا يوجد محتوى للتصدير.' }}</pre>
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
                class="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-500"
                @click="handleExport"
            >
                تصدير
            </button>
        </template>
    </EditorModal>
</template>
