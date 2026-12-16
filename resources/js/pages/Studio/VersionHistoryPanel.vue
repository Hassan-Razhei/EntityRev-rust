<script setup lang="ts">
// ─── Version history panel ──────────────────────────────────────────────
// Slide-over list of a node's revisions with plain-text preview and restore.

import { computed, onMounted, onUnmounted, toRef } from 'vue';

import { useVersionHistory } from '../../composables/useVersionHistory';
import type { VersionSummary } from '../../composables/studioContracts';

const props = withDefaults(
    defineProps<{
        versions?: VersionSummary[];
        count?: number;
        type: string;
        slug: string;
        nodeId?: string | null;
        disabled?: boolean;
        loadError?: string | null;
    }>(),
    {
        versions: () => [],
        count: 0,
        nodeId: null,
        disabled: false,
        loadError: null,
    },
);

const emit = defineEmits<{
    close: [];
    restored: [payload: { versionNumber: number }];
}>();

const { selectedVersion, preview, isLoadingPreview, isRestoring, error, hasMatchingLock, loadPreview, restore } =
    useVersionHistory({
        type: toRef(props, 'type'),
        slug: toRef(props, 'slug'),
        nodeId: toRef(props, 'nodeId'),
    });

const restoreDisabled = computed(() => props.disabled || !hasMatchingLock.value || isRestoring.value);

const formatDateTime = (value: string | null | undefined): string => {
    if (!value) {
        return '';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    return new Intl.DateTimeFormat('ar', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(date);
};

const selectVersion = (version: VersionSummary): void => {
    void loadPreview(version.version_number);
};

const restoreSelectedVersion = async (): Promise<void> => {
    if (selectedVersion.value === null) {
        return;
    }

    const versionNumber = selectedVersion.value;
    const restored = await restore(versionNumber);

    if (restored) {
        emit('restored', { versionNumber });
        emit('close');
    }
};

const handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
        emit('close');
    }
};

onMounted(() => window.addEventListener('keydown', handleKeydown));
onUnmounted(() => window.removeEventListener('keydown', handleKeydown));
</script>

<template>
    <aside
        id="studio-history-panel"
        dir="rtl"
        role="dialog"
        aria-label="سجل النسخ"
        class="fixed bottom-0 right-0 top-12 z-[80] flex w-96 max-w-full flex-col border-l border-gray-800 bg-[#1e1e1e] text-gray-200 shadow-2xl shadow-black/50"
    >
        <header class="flex shrink-0 items-center justify-between gap-3 border-b border-gray-800 px-4 py-3">
            <div class="flex min-w-0 items-center gap-2">
                <svg
                    class="h-4 w-4 shrink-0 text-amber-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                >
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
                    <path d="M3 3v5h5"></path>
                    <path d="M12 7v5l4 2"></path>
                </svg>
                <h2 class="text-sm font-bold text-white">سجل النسخ</h2>
                <span
                    class="rounded-full border border-gray-700 bg-gray-800 px-2 py-0.5 text-[10px] font-mono text-gray-300"
                >
                    {{ count }} نسخة
                </span>
            </div>

            <button
                type="button"
                class="rounded-md p-1 text-gray-400 transition-colors hover:bg-white/5 hover:text-white"
                aria-label="إغلاق سجل النسخ"
                @click="emit('close')"
            >
                <svg
                    class="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                >
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            </button>
        </header>

        <div
            v-if="error || loadError"
            role="alert"
            class="shrink-0 border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-[11px] text-red-200"
        >
            {{ error || loadError }}
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto">
            <div v-if="versions.length === 0" class="px-4 py-8 text-center text-xs italic text-gray-500">
                لا توجد مراجعات بعد.
            </div>

            <ul v-else class="divide-y divide-gray-800">
                <li v-for="version in versions" :key="version.version_number">
                    <button
                        type="button"
                        class="flex w-full flex-col gap-1.5 px-4 py-3 text-right transition-colors hover:bg-white/5"
                        :class="
                            selectedVersion === version.version_number
                                ? 'bg-amber-500/10 text-amber-100'
                                : 'text-gray-300'
                        "
                        :data-version-number="version.version_number"
                        :aria-label="`معاينة النسخة رقم ${version.version_number}`"
                        :aria-pressed="selectedVersion === version.version_number"
                        @click="selectVersion(version)"
                    >
                        <span class="flex items-center justify-between gap-2">
                            <span class="text-xs font-bold">النسخة #{{ version.version_number }}</span>
                            <span class="text-[10px] text-gray-500">{{ formatDateTime(version.created_at) }}</span>
                        </span>

                        <span v-if="version.change_summary" class="text-[11px] leading-5 text-gray-400">
                            {{ version.change_summary }}
                        </span>
                        <span v-else class="text-[11px] italic text-gray-600">بلا وصف تغيير</span>

                        <span class="text-[10px] text-gray-500">{{ version.word_count }} كلمة</span>
                    </button>
                </li>
            </ul>
        </div>

        <section
            v-if="selectedVersion !== null"
            class="shrink-0 border-t border-gray-800 bg-[#181818]"
            aria-live="polite"
        >
            <div class="max-h-[45vh] overflow-y-auto p-4">
                <div v-if="isLoadingPreview" class="flex items-center gap-2 py-6 text-xs text-gray-400">
                    <span class="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400"></span>
                    جارٍ تحميل المعاينة...
                </div>

                <template v-else-if="preview">
                    <div class="mb-2 flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <h3 class="truncate text-xs font-bold text-white">{{ preview.title }}</h3>
                            <span class="text-[10px] text-gray-500">
                                النسخة #{{ preview.version_number }} — {{ preview.word_count }} كلمة
                            </span>
                        </div>
                    </div>

                    <pre
                        v-if="preview.plain_text"
                        class="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-md border border-gray-700 bg-gray-950 p-3 text-[11px] leading-6 text-gray-200"
                        dir="auto"
                        >{{ preview.plain_text }}</pre>
                    <p v-else class="rounded-md border border-dashed border-gray-700 p-3 text-[11px] text-gray-500">
                        لا يوجد نص عادي محفوظ لهذه النسخة.
                    </p>

                    <p v-if="props.disabled" class="mt-2 text-[10px] text-gray-500">
                        الاسترجاع غير متاح في العرض الكامل.
                    </p>
                    <p v-else-if="!hasMatchingLock" class="mt-2 text-[10px] text-amber-300/80">
                        احجز القفل أولاً لتمكين الاسترجاع.
                    </p>

                    <button
                        type="button"
                        class="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-gray-700 disabled:text-gray-400"
                        :disabled="restoreDisabled"
                        :aria-label="`استرجاع النسخة رقم ${selectedVersion}`"
                        @click="restoreSelectedVersion"
                    >
                        <svg
                            class="h-3.5 w-3.5"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            aria-hidden="true"
                        >
                            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
                            <path d="M3 3v5h5"></path>
                        </svg>
                        {{ isRestoring ? 'جارٍ الاسترجاع...' : 'استرجاع هذه النسخة' }}
                    </button>
                </template>

                <p v-else class="py-6 text-center text-[11px] text-gray-500">تعذر تحميل معاينة هذه النسخة.</p>
            </div>
        </section>
    </aside>
</template>
