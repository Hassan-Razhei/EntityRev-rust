<script setup lang="ts">
// ─── Segment editor row ─────────────────────────────────────────────────
// One segment with local drafts: title, start and end. Saving emits the
// changed row; the parent decides whether it becomes a PUT /api/segments.

import { computed, ref, watch } from 'vue';

import type { MediaSegment } from '../../../composables/mediaStore';
import { formatMediaTime, parseMediaTime } from '../../../composables/useMedia';
import { segmentEnd, segmentStart, segmentTitle, type SegmentEditorVariant } from './segmentEditor';

const props = defineProps<{
    segment: MediaSegment;
    index: number;
    duration: number;
    variant: SegmentEditorVariant;
}>();

const emit = defineEmits<{
    update: [segment: MediaSegment];
    delete: [segment: MediaSegment];
    seek: [seconds: number];
    open: [segment: MediaSegment];
}>();

const title = ref('');
const start = ref('');
const end = ref('');

const reset = (): void => {
    title.value = segmentTitle(props.segment);
    start.value = formatMediaTime(segmentStart(props.segment));
    const endValue = segmentEnd(props.segment);
    end.value = endValue === null ? '' : formatMediaTime(endValue);
};

watch(() => props.segment, reset, { immediate: true, deep: true });

const parsedStart = computed(() => parseMediaTime(start.value));
const parsedEnd = computed<number | null>(() => (end.value.trim() === '' ? null : parseMediaTime(end.value)));

const error = computed<string>(() => {
    if (Number.isNaN(parsedStart.value)) {
        return 'صيغة وقت البداية غير صحيحة';
    }

    if (parsedEnd.value !== null && Number.isNaN(parsedEnd.value)) {
        return 'صيغة وقت النهاية غير صحيحة';
    }

    if (props.duration > 0 && parsedStart.value > props.duration) {
        return 'البداية تتجاوز مدة الملف';
    }

    if (props.duration > 0 && parsedEnd.value !== null && parsedEnd.value > props.duration) {
        return 'النهاية تتجاوز مدة الملف';
    }

    if (parsedEnd.value !== null && parsedEnd.value <= parsedStart.value) {
        return 'النهاية يجب أن تكون بعد البداية';
    }

    return '';
});

const isDirty = computed<boolean>(
    () =>
        title.value !== segmentTitle(props.segment) ||
        start.value !== formatMediaTime(segmentStart(props.segment)) ||
        end.value !== (segmentEnd(props.segment) === null ? '' : formatMediaTime(segmentEnd(props.segment) ?? 0)),
);

const save = (): void => {
    if (error.value || !isDirty.value) {
        return;
    }

    emit('update', {
        ...props.segment,
        title: title.value.trim() || segmentTitle(props.segment),
        label: title.value.trim() || segmentTitle(props.segment),
        start: parsedStart.value,
        end: parsedEnd.value ?? undefined,
    });
};
</script>

<template>
    <div
        class="rounded-lg border border-white/10 bg-white/[0.03] p-2 transition hover:border-white/20"
        :class="variant === 'video' ? 'border-r-4 border-r-indigo-500' : ''"
    >
        <div class="flex flex-wrap items-center gap-1.5">
            <span
                v-if="variant === 'video'"
                class="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[9px] font-bold text-indigo-400"
            >
                #{{ index + 1 }}
            </span>

            <button
                type="button"
                class="shrink-0 rounded bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-lime-400 transition hover:bg-white/10"
                :title="`انتقال إلى ${formatMediaTime(segmentStart(segment))}`"
                dir="ltr"
                @click="emit('seek', segmentStart(segment))"
            >
                ▶ {{ formatMediaTime(segmentStart(segment)) }}
            </button>

            <input
                v-model="title"
                type="text"
                class="min-w-0 flex-1 rounded border border-white/10 bg-black/30 px-2 py-1 text-[11px] font-bold text-gray-200 outline-none focus:border-lime-500/50"
                :placeholder="variant === 'video' ? 'عنوان المشهد...' : 'عنوان المقطع...'"
                :aria-label="variant === 'video' ? 'عنوان المشهد' : 'عنوان المقطع'"
            />

            <input
                v-model="start"
                type="text"
                class="w-14 rounded border border-white/10 bg-black/30 px-1 py-1 text-center font-mono text-[10px] text-lime-400 outline-none focus:border-lime-500/50"
                placeholder="00:00"
                aria-label="وقت البداية"
                dir="ltr"
            />
            <span class="text-[10px] text-gray-600">←</span>
            <input
                v-model="end"
                type="text"
                class="w-14 rounded border border-white/10 bg-black/30 px-1 py-1 text-center font-mono text-[10px] text-blue-400 outline-none focus:border-blue-500/50"
                placeholder="00:00"
                aria-label="وقت النهاية"
                dir="ltr"
            />

            <button
                type="button"
                class="shrink-0 rounded bg-lime-500/10 px-1.5 py-0.5 text-[9px] font-bold text-lime-400 transition hover:bg-lime-500/20 disabled:cursor-not-allowed disabled:opacity-30"
                :disabled="Boolean(error) || !isDirty"
                title="حفظ التعديلات"
                @click="save"
            >
                حفظ
            </button>
            <button
                v-if="isDirty"
                type="button"
                class="shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-gray-400 transition hover:bg-white/10"
                title="تراجع"
                @click="reset"
            >
                تراجع
            </button>
            <button
                type="button"
                class="shrink-0 rounded bg-blue-500/10 px-1.5 py-0.5 text-[9px] font-bold text-blue-400 transition hover:bg-blue-500/20"
                :title="variant === 'video' ? 'فتح المشهد في المحرر' : 'فتح تفريغ المقطع في المحرر'"
                @click="emit('open', segment)"
            >
                فتح
            </button>
            <button
                type="button"
                class="shrink-0 rounded px-1 py-0.5 text-[11px] text-red-400 transition hover:bg-red-500/10 hover:text-red-300"
                :aria-label="variant === 'video' ? 'حذف المشهد' : 'حذف المقطع'"
                @click="emit('delete', segment)"
            >
                🗑️
            </button>
        </div>

        <p v-if="error" class="mt-1 text-[9px] font-bold text-red-400">⚠️ {{ error }}</p>
    </div>
</template>
