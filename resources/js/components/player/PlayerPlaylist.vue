<script setup lang="ts">
// ─── Player playlist ────────────────────────────────────────────────────
// Segment list with navigation, inline add and edit forms, validation
// against the media duration, and delete requests.

import { computed, nextTick, onMounted, ref, watch } from 'vue';

import type { MediaSegment } from '../../composables/mediaStore';
import { formatMediaTime, parseMediaTime } from '../../composables/useMedia';
import PlayerIcon from './PlayerIcon.vue';

const props = withDefaults(
    defineProps<{
        title?: string;
        segments?: MediaSegment[];
        activeSlug?: string | null;
        currentTime?: number;
        duration?: number;
        canManageSegments?: boolean;
    }>(),
    {
        title: '',
        segments: () => [],
        activeSlug: null,
        currentTime: 0,
        duration: 0,
        canManageSegments: true,
    },
);

const emit = defineEmits<{
    select: [segment: MediaSegment];
    close: [];
    add: [];
    delete: [segment: MediaSegment];
    update: [segment: MediaSegment];
    'commit-add': [payload: { start: number; title: string }];
    'navigate-full': [];
}>();

const isSegmentsExpanded = ref(true);
const scrollContainer = ref<HTMLElement | null>(null);

const activeSegment = computed<MediaSegment | null>(
    () => props.segments.find((segment) => segment.slug === props.activeSlug) ?? null,
);

const isArabic = (text: string): boolean => !text || /[\u0600-\u06FF]/.test(text);

const scrollToActive = (): void => {
    void nextTick(() => {
        const container = scrollContainer.value;

        if (!container) {
            return;
        }

        const target = container.querySelector<HTMLElement>('[data-active-segment="true"]') ?? container;
        target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    });
};

watch(
    () => props.activeSlug,
    () => scrollToActive(),
);

onMounted(() => scrollToActive());

// ─── Editing ────────────────────────────────────────────────────────────

const editingSlug = ref<string | null>(null);
const editingTitle = ref('');
const editingTime = ref('');
const editErrorMsg = ref('');
const rootElement = ref<HTMLElement | null>(null);

const startEditing = (segment: MediaSegment): void => {
    editingSlug.value = segment.slug ?? null;
    editingTitle.value = segment.label ?? segment.title ?? '';
    editingTime.value = formatMediaTime(Number(segment.start) || 0);
    editErrorMsg.value = '';
    void nextTick(() => {
        rootElement.value?.querySelector<HTMLInputElement>('.player-edit-title-input')?.focus();
    });
};

const cancelEditing = (): void => {
    editingSlug.value = null;
    editingTitle.value = '';
    editingTime.value = '';
    editErrorMsg.value = '';
};

const saveEditing = (): void => {
    if (!editingSlug.value) {
        return;
    }

    editErrorMsg.value = '';

    const segment = props.segments.find((item) => item.slug === editingSlug.value);

    if (!segment) {
        return;
    }

    const newSeconds = parseMediaTime(editingTime.value);

    if (Number.isNaN(newSeconds)) {
        editErrorMsg.value = 'صيغة الوقت غير صحيحة';

        return;
    }

    if (props.duration > 0 && newSeconds > props.duration) {
        editErrorMsg.value = `يتجاوز مدة الملف (${formatMediaTime(props.duration)})`;

        return;
    }

    const titleChanged = editingTitle.value.trim() !== (segment.title ?? segment.label ?? '');
    const timeChanged = Math.abs(newSeconds - (Number(segment.start) || 0)) > 0.1;

    if (titleChanged || timeChanged) {
        emit('update', {
            ...segment,
            title: editingTitle.value.trim() || segment.title,
            start: newSeconds,
        });
    }

    cancelEditing();
};

const startEditingActive = (): void => {
    if (activeSegment.value) {
        startEditing(activeSegment.value);
    }
};

// ─── Adding ────────────────────────────────────────────────────────────

const isAdding = ref(false);
const newTitle = ref('');
const newTime = ref('');
const capturedSeconds = ref(0);
const manualInputRef = ref<HTMLInputElement | null>(null);
const errorMsg = ref('');

const openAddUI = (seconds: number): void => {
    capturedSeconds.value = seconds;
    newTitle.value = '';
    newTime.value = formatMediaTime(seconds);
    errorMsg.value = '';
    isAdding.value = true;
    void nextTick(() => {
        manualInputRef.value?.focus();
    });
};

const cancelAdd = (): void => {
    isAdding.value = false;
    errorMsg.value = '';
};

const saveManual = (): void => {
    errorMsg.value = '';
    const seconds = parseMediaTime(newTime.value);

    if (Number.isNaN(seconds)) {
        errorMsg.value = 'صيغة الوقت غير صحيحة (مثال: 1:30 أو 0:45)';

        return;
    }

    if (props.duration > 0 && seconds > props.duration) {
        errorMsg.value = `الوقت يتجاوز مدة الملف (الحد الأقصى: ${formatMediaTime(props.duration)})`;

        return;
    }

    const title = newTitle.value.trim() || `مقطع عند ${formatMediaTime(seconds)}`;
    emit('commit-add', { start: seconds, title });
    isAdding.value = false;
};

const handleAddClick = (): void => {
    emit('add');
    void nextTick(() => {
        openAddUI(props.currentTime);
    });
};
</script>

<template>
    <div
        ref="rootElement"
        class="playlist flex h-full w-full flex-col overflow-hidden border-l border-[#222] bg-[#0a0a0a] font-sans text-[#aaa] shadow-2xl"
        dir="ltr"
    >
        <!-- Minimal window controls -->
        <div class="pl-header mt-1 flex h-[20px] shrink-0 items-center justify-between px-2">
            <div
                v-if="canManageSegments"
                class="flex items-center gap-1 transition-opacity duration-300"
                :class="{ 'pointer-events-none opacity-30': isAdding }"
            >
                <button
                    type="button"
                    class="text-lime-400 transition-transform hover:text-lime-300 active:scale-95"
                    title="Add Segment"
                    aria-label="إضافة مقطع"
                    @click="handleAddClick"
                >
                    <PlayerIcon name="plus" class="h-3 w-3" />
                </button>
                <button
                    type="button"
                    class="text-yellow-400 transition-transform hover:text-yellow-300 active:scale-95 disabled:cursor-not-allowed disabled:text-gray-600"
                    title="Edit Segment Title"
                    aria-label="تعديل عنوان المقطع"
                    :disabled="!activeSlug"
                    @click="startEditingActive"
                >
                    <PlayerIcon name="edit" class="h-3 w-3" />
                </button>
                <button
                    type="button"
                    class="text-red-400 transition-transform hover:text-red-300 active:scale-95 disabled:cursor-not-allowed disabled:text-gray-600"
                    title="Delete Segment"
                    aria-label="حذف المقطع"
                    :disabled="!activeSegment"
                    @click="activeSegment && $emit('delete', activeSegment)"
                >
                    <PlayerIcon name="trash" class="h-3 w-3" />
                </button>
            </div>

            <div class="flex items-center gap-2">
                <PlayerIcon name="minus" class="h-3 w-3 text-gray-400 transition-colors hover:text-white" />
                <button
                    type="button"
                    class="text-red-500 transition-colors hover:text-red-400"
                    aria-label="إغلاق قائمة الفصول"
                    @click="$emit('close')"
                >
                    <PlayerIcon name="x" class="h-3 w-3" />
                </button>
            </div>
        </div>

        <!-- Add segment form -->
        <div
            v-if="canManageSegments && isAdding"
            class="border-b border-white/[0.03] bg-[#141414] px-1.5 py-1"
            dir="rtl"
        >
            <div class="flex items-center gap-1">
                <input
                    ref="manualInputRef"
                    v-model="newTitle"
                    placeholder="عنوان.."
                    aria-label="عنوان المقطع"
                    class="min-w-0 flex-1 border-b border-white/10 bg-transparent pb-0.5 text-[10px] text-white placeholder-gray-600 transition-colors focus:border-lime-400/50 focus:outline-none"
                    @keyup.enter="saveManual"
                />
                <input
                    v-model="newTime"
                    placeholder="00:00"
                    aria-label="وقت المقطع"
                    class="w-9 border-b border-white/10 bg-transparent pb-0.5 text-center font-mono text-[8px] text-lime-400 placeholder-lime-400/40 transition-colors focus:border-lime-400/50 focus:outline-none"
                    @keyup.enter="saveManual"
                />
                <button
                    type="button"
                    class="shrink-0 text-lime-400 transition-colors hover:text-lime-300"
                    title="حفظ"
                    aria-label="حفظ المقطع"
                    @click="saveManual"
                >
                    <PlayerIcon name="check" class="h-2.5 w-2.5" />
                </button>
                <button
                    type="button"
                    class="shrink-0 text-red-400 transition-colors hover:text-red-300"
                    title="إلغاء"
                    aria-label="إلغاء إضافة المقطع"
                    @click="cancelAdd"
                >
                    <PlayerIcon name="x" class="h-2.5 w-2.5" />
                </button>
            </div>
            <div v-if="errorMsg" class="mt-1 rounded-md border border-red-500/30 bg-red-950/50 px-2 py-1" role="alert">
                <div class="animate-pulse text-center text-[9px] font-bold tracking-wide text-red-400">
                    ⚠️ {{ errorMsg }}
                </div>
            </div>
        </div>

        <!-- Media root -->
        <div
            class="flex items-center gap-2 border-b border-[#222] bg-white/[0.03] px-3 py-2 text-lime-400 transition-all"
        >
            <span
                class="flex-1 cursor-pointer truncate text-[10px] font-bold tracking-tight uppercase transition-colors hover:text-white"
                :class="isArabic(title) ? 'text-right' : 'text-left'"
                title="عرض كامل المحتوى"
                @click="$emit('navigate-full')"
            >
                {{ title || 'Original Full View' }}
            </span>

            <div
                class="ml-1 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded transition-colors hover:bg-white/5"
                @click="isSegmentsExpanded = !isSegmentsExpanded"
            >
                <PlayerIcon
                    :name="isSegmentsExpanded ? 'chevron-down' : 'chevron-right'"
                    class="h-3 w-3"
                    :class="!activeSlug ? 'text-lime-400' : 'text-blue-400'"
                />
            </div>
        </div>

        <!-- Scrollable segment tree -->
        <div ref="scrollContainer" class="relative flex-1 overflow-y-auto pt-0 pb-2">
            <div v-if="isSegmentsExpanded" class="relative ml-3 flex flex-col pl-0.5">
                <div
                    v-for="(segment, index) in segments"
                    :key="String(segment.slug ?? segment.id ?? index)"
                    :data-active-segment="segment.slug === activeSlug ? 'true' : 'false'"
                    class="item group relative mb-0.5 cursor-pointer rounded-l-md px-2 py-0.5 transition-all"
                    :class="
                        segment.slug === activeSlug
                            ? 'font-bold text-lime-400'
                            : 'font-bold text-blue-400 hover:text-blue-300'
                    "
                    @click="editingSlug !== segment.slug && $emit('select', segment)"
                >
                    <!-- Editing mode -->
                    <div v-if="editingSlug === segment.slug" class="flex flex-col gap-1 py-1" dir="rtl" @click.stop>
                        <input
                            v-model="editingTitle"
                            class="player-edit-title-input w-full rounded border border-lime-500/30 bg-[#222] px-2 py-1 font-sans text-[10px] text-white focus:ring-1 focus:ring-lime-500 focus:outline-none"
                            placeholder="العنوان"
                            @keyup.enter="saveEditing"
                            @keyup.esc="cancelEditing"
                        />
                        <input
                            v-model="editingTime"
                            class="w-full rounded border border-lime-500/30 bg-[#222] px-2 py-1 text-center font-mono text-[9px] text-lime-400 focus:ring-1 focus:ring-lime-500 focus:outline-none"
                            placeholder="00:00"
                            @keyup.enter="saveEditing"
                            @keyup.esc="cancelEditing"
                        />
                        <div v-if="editErrorMsg" class="animate-pulse text-center text-[8px] font-bold text-red-400">
                            ⚠️ {{ editErrorMsg }}
                        </div>
                        <div class="flex justify-center gap-1">
                            <button
                                type="button"
                                class="rounded bg-lime-500/10 px-2 py-0.5 text-lime-400 transition-colors hover:bg-lime-500/20 hover:text-lime-300"
                                title="حفظ"
                                @click="saveEditing"
                            >
                                <PlayerIcon name="check" class="h-3 w-3" />
                            </button>
                            <button
                                type="button"
                                class="rounded bg-red-500/10 px-2 py-0.5 text-red-400 transition-colors hover:bg-red-500/20 hover:text-red-300"
                                title="إلغاء"
                                @click="cancelEditing"
                            >
                                <PlayerIcon name="x" class="h-3 w-3" />
                            </button>
                        </div>
                    </div>

                    <!-- Display mode -->
                    <div v-else class="flex w-full min-w-0 items-center justify-between gap-2" dir="rtl">
                        <div class="min-w-0 flex-1 text-right">
                            <span
                                class="block truncate text-[10px] transition-colors"
                                :title="segment.label ?? segment.title"
                                @dblclick.stop="startEditing(segment)"
                            >
                                <bdi dir="auto">{{ segment.label ?? segment.title ?? 'مقطع غير مسمى' }}</bdi>
                            </span>
                        </div>

                        <span
                            class="shrink-0 font-mono text-[8px]"
                            dir="ltr"
                            :class="segment.slug === activeSlug ? 'font-bold text-lime-400' : 'text-blue-400'"
                        >
                            {{ formatMediaTime(Number(segment.start) || 0) }}
                        </span>
                    </div>
                </div>

                <div
                    v-if="segments.length === 0"
                    class="mt-1 border-t border-white/[0.03] p-6 text-center font-sans text-[9px] text-[#444] italic"
                >
                    No segments
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.playlist::-webkit-scrollbar {
    width: 6px;
}

.playlist::-webkit-scrollbar-track {
    background: transparent;
}

.playlist::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.05);
    border-radius: 10px;
}

.playlist::-webkit-scrollbar-thumb:hover {
    background: rgba(255, 255, 255, 0.1);
}
</style>
