<script setup lang="ts">
// ─── Segment editor panel ──────────────────────────────────────────────
// Shared body of the audio/video segment editors: an add form anchored at the
// playhead plus one editable row per segment. All persistence is delegated to
// EditorPane through the emitted events.

import { computed, ref } from 'vue';

import type { MediaSegment } from '../../../composables/mediaStore';
import { formatMediaTime, parseMediaTime } from '../../../composables/useMedia';
import SegmentEditorRow from './SegmentEditorRow.vue';
import type { SegmentCreatePayload, SegmentEditorEmit, SegmentEditorVariant } from './segmentEditor';

const props = withDefaults(
    defineProps<{
        variant?: SegmentEditorVariant;
        segments?: MediaSegment[];
        currentTime?: number;
        duration?: number;
        busy?: boolean;
    }>(),
    {
        variant: 'audio',
        segments: () => [],
        currentTime: 0,
        duration: 0,
        busy: false,
    },
);

const emit = defineEmits<SegmentEditorEmit>();

const isVideo = computed(() => props.variant === 'video');
const heading = computed(() => (isVideo.value ? 'فهرسة المشاهد المرئية' : 'تفريغ المقاطع الصوتية'));

const isAdding = ref(false);
const newTitle = ref('');
const newStart = ref('');
const newEnd = ref('');

const openAdd = (): void => {
    isAdding.value = true;
    newTitle.value = isVideo.value ? 'مشهد جديد' : 'مقطع جديد';
    newStart.value = formatMediaTime(props.currentTime);
    newEnd.value = '';
};

const cancelAdd = (): void => {
    isAdding.value = false;
};

const addError = computed<string>(() => {
    const start = parseMediaTime(newStart.value);
    const end = newEnd.value.trim() === '' ? null : parseMediaTime(newEnd.value);

    if (Number.isNaN(start)) {
        return 'صيغة وقت البداية غير صحيحة';
    }

    if (end !== null && Number.isNaN(end)) {
        return 'صيغة وقت النهاية غير صحيحة';
    }

    if (props.duration > 0 && start > props.duration) {
        return 'البداية تتجاوز مدة الملف';
    }

    if (props.duration > 0 && end !== null && end > props.duration) {
        return 'النهاية تتجاوز مدة الملف';
    }

    if (end !== null && end <= start) {
        return 'النهاية يجب أن تكون بعد البداية';
    }

    if (newTitle.value.trim() === '') {
        return 'العنوان مطلوب';
    }

    return '';
});

const commitAdd = (): void => {
    if (addError.value) {
        return;
    }

    const payload: SegmentCreatePayload = {
        title: newTitle.value.trim(),
        start: parseMediaTime(newStart.value),
        end: newEnd.value.trim() === '' ? null : parseMediaTime(newEnd.value),
    };

    emit('create', payload);
    isAdding.value = false;
};
</script>

<template>
    <section class="flex flex-col gap-2 text-gray-300" dir="rtl">
        <header class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="flex items-center gap-2 text-[11px] font-black text-white">
                <span>{{ heading }}</span>
                <span class="rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] font-bold text-gray-500">
                    {{ segments.length }}
                </span>
            </h3>

            <div class="flex items-center gap-1.5 text-[10px]">
                <span class="rounded bg-white/5 px-1.5 py-0.5 font-mono text-lime-400" dir="ltr">
                    {{ formatMediaTime(currentTime) }}
                </span>
                <button
                    type="button"
                    class="rounded border border-white/10 px-2 py-0.5 font-bold text-gray-300 transition hover:border-lime-500/40 hover:text-lime-400 disabled:opacity-40"
                    :disabled="busy"
                    @click="isAdding ? cancelAdd() : openAdd()"
                >
                    {{ isAdding ? 'إلغاء' : 'إضافة عند الموضع' }}
                </button>
            </div>
        </header>

        <form
            v-if="isAdding"
            class="rounded-lg border border-lime-500/20 bg-lime-500/5 p-2"
            @submit.prevent="commitAdd"
        >
            <div class="flex flex-wrap items-center gap-1.5">
                <input
                    v-model="newTitle"
                    type="text"
                    class="min-w-0 flex-1 rounded border border-white/10 bg-black/30 px-2 py-1 text-[11px] font-bold text-gray-200 outline-none focus:border-lime-500/50"
                    :placeholder="isVideo ? 'عنوان المشهد...' : 'عنوان المقطع...'"
                    aria-label="عنوان العنصر الجديد"
                />
                <input
                    v-model="newStart"
                    type="text"
                    class="w-14 rounded border border-white/10 bg-black/30 px-1 py-1 text-center font-mono text-[10px] text-lime-400 outline-none focus:border-lime-500/50"
                    aria-label="وقت البداية"
                    dir="ltr"
                />
                <span class="text-[10px] text-gray-600">←</span>
                <input
                    v-model="newEnd"
                    type="text"
                    class="w-14 rounded border border-white/10 bg-black/30 px-1 py-1 text-center font-mono text-[10px] text-blue-400 outline-none focus:border-blue-500/50"
                    placeholder="00:00"
                    aria-label="وقت النهاية"
                    dir="ltr"
                />
                <button
                    type="submit"
                    class="rounded bg-lime-500/10 px-2 py-1 text-[9px] font-bold text-lime-400 transition hover:bg-lime-500/20 disabled:cursor-not-allowed disabled:opacity-30"
                    :disabled="Boolean(addError) || busy"
                >
                    إضافة
                </button>
            </div>
            <p v-if="addError" class="mt-1 text-[9px] font-bold text-red-400">⚠️ {{ addError }}</p>
        </form>

        <div class="flex max-h-64 flex-col gap-1 overflow-y-auto pr-0.5">
            <SegmentEditorRow
                v-for="(segment, index) in segments"
                :key="String(segment.id ?? segment.slug ?? index)"
                :segment="segment"
                :index="index"
                :duration="duration"
                :variant="variant"
                @update="(updated) => emit('update', updated)"
                @delete="(deleted) => emit('delete', deleted)"
                @seek="(seconds) => emit('seek', seconds)"
                @open="(opened) => emit('open', opened)"
            />

            <div
                v-if="segments.length === 0"
                class="rounded-xl border border-dashed border-white/10 px-3 py-8 text-center text-[10px] text-gray-500"
            >
                {{
                    isVideo
                        ? 'لا توجد مشاهد مؤرشفة. ابدأ بالتوثيق الآن.'
                        : 'لا توجد مقاطع مضافة بعد. ابدأ بإضافة أول مقطع!'
                }}
            </div>
        </div>
    </section>
</template>
