<script setup lang="ts">
// ─── Studio add button ──────────────────────────────────────────────────
// Header dropdown that creates a structural node (or a timed media segment)
// from the entity's allowed node types.

import { computed, onMounted, onUnmounted, ref } from 'vue';

import { useMediaStore } from '../../composables/mediaStore';
import { useStudioContentProcess } from '../../composables/useStudioContentProcess';
import type { ContentNodeType, NodeTypeOption } from '../../composables/studioContracts';

const props = withDefaults(
    defineProps<{
        nodeTypes: NodeTypeOption[];
        isMedia?: boolean;
        durationMs?: number | null;
        currentTime?: number;
    }>(),
    {
        isMedia: false,
        durationMs: null,
        currentTime: 0,
    },
);

const emit = defineEmits<{
    'insert-node': [payload: { type: ContentNodeType; title: string; time: number | null }];
    error: [message: string];
}>();

const mediaStore = useMediaStore();
const { insertNode } = useStudioContentProcess();

const isOpen = ref(false);
const selectedType = ref<NodeTypeOption | null>(null);
const nodeTitle = ref('');
const formattedNodeTime = ref('00:00');
const isSubmitting = ref(false);
const insertError = ref<string | null>(null);
const containerRef = ref<HTMLElement | null>(null);

const parsedTime = computed(() => mediaStore.parseTime(formattedNodeTime.value));

const maxDuration = computed(() => {
    if (mediaStore.mediaDuration > 0) {
        return mediaStore.mediaDuration;
    }

    return props.durationMs ? props.durationMs / 1000 : 0;
});

const timeError = computed<string | null>(() => {
    if (!props.isMedia || !selectedType.value) {
        return null;
    }

    if (!Number.isFinite(parsedTime.value)) {
        return '⚠️ صيغة الوقت غير صالحة — استخدم MM:SS أو HH:MM:SS';
    }

    if (parsedTime.value < 0) {
        return '⚠️ لا يمكن أن يكون الوقت سالباً';
    }

    if (maxDuration.value > 0 && parsedTime.value > maxDuration.value) {
        return `⚠️ الوقت يتجاوز مدة الملف (الحد الأقصى: ${mediaStore.formatTime(maxDuration.value)})`;
    }

    return null;
});

const isTimeInvalid = computed(() => timeError.value !== null);

const toggleDropdown = (): void => {
    isOpen.value = !isOpen.value;

    if (isOpen.value) {
        selectedType.value = null;
        nodeTitle.value = '';
        formattedNodeTime.value = '00:00';
        insertError.value = null;
    }
};

const selectType = (type: NodeTypeOption): void => {
    selectedType.value = type;

    if (props.isMedia) {
        const seconds = Math.floor(Number(props.currentTime) || 0);
        formattedNodeTime.value = mediaStore.formatTime(seconds);
        nodeTitle.value = `${type.label} عند ${formattedNodeTime.value}`;
    } else {
        nodeTitle.value = `${type.label} جديد`;
    }
};

const handleClickOutside = (event: MouseEvent): void => {
    const target = event.target as Node | null;

    if (isOpen.value && containerRef.value && target && !containerRef.value.contains(target)) {
        isOpen.value = false;
    }
};

onMounted(() => document.addEventListener('click', handleClickOutside));
onUnmounted(() => document.removeEventListener('click', handleClickOutside));

const handleSubmit = async (): Promise<void> => {
    if (isSubmitting.value || !selectedType.value || !nodeTitle.value) {
        return;
    }

    if (isTimeInvalid.value) {
        insertError.value = timeError.value;

        if (timeError.value) {
            emit('error', timeError.value);
        }

        return;
    }

    const finalTime = props.isMedia ? parsedTime.value : null;

    isSubmitting.value = true;
    insertError.value = null;

    try {
        const result = await insertNode(selectedType.value.value, nodeTitle.value, finalTime);

        if (!result.ok) {
            insertError.value = result.message ?? 'تعذر إضافة العنصر.';
            emit('error', insertError.value);

            return;
        }

        emit('insert-node', {
            type: selectedType.value.value,
            title: nodeTitle.value,
            time: finalTime,
        });

        isOpen.value = false;
    } catch (error) {
        insertError.value = error instanceof Error ? error.message : 'تعذر إضافة العنصر.';
        emit('error', insertError.value);
    } finally {
        isSubmitting.value = false;
    }
};
</script>

<template>
    <div ref="containerRef" class="relative inline-block shrink-0 text-right" dir="rtl">
        <button
            type="button"
            class="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg shadow-emerald-900/20 transition-all hover:bg-emerald-500 active:scale-95"
            title="إضافة عنصر هيكلي"
            @click.stop="toggleDropdown"
        >
            <svg
                class="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
            >
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
            <span>إضافة</span>
            <svg
                class="h-3 w-3 opacity-70"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
            >
                <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
        </button>

        <div
            v-if="isOpen"
            class="absolute right-0 z-[100] mt-2 w-56 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900 shadow-2xl"
        >
            <div v-if="!selectedType" class="py-1">
                <div class="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    اختر نوع العنصر
                </div>
                <button
                    v-for="type in nodeTypes"
                    :key="type.value"
                    type="button"
                    class="flex h-9 w-full items-center justify-between px-3 text-xs text-zinc-300 transition-colors hover:bg-zinc-800"
                    @click.stop="selectType(type)"
                >
                    <span>{{ type.label }}</span>
                    <span class="rounded border border-zinc-700 px-1.5 py-0.5 text-[9px] opacity-40">
                        {{ type.value }}
                    </span>
                </button>
                <div v-if="nodeTypes.length === 0" class="px-3 py-4 text-center text-[11px] italic text-zinc-500">
                    لا توجد أنواع متاحة لهذا الكيان.
                </div>
            </div>

            <div v-else class="bg-zinc-800/50 p-3">
                <div class="mb-2 text-[10px] font-bold text-emerald-400">إضافة {{ selectedType.label }}</div>

                <div
                    class="mb-1 flex items-center overflow-hidden rounded border bg-zinc-900 transition-colors"
                    :class="
                        isTimeInvalid
                            ? 'border-red-500 bg-red-500/5'
                            : 'border-zinc-700 focus-within:border-emerald-500'
                    "
                >
                    <input
                        v-model="nodeTitle"
                        type="text"
                        class="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs text-white placeholder-zinc-600 focus:outline-none"
                        placeholder="العنوان..."
                        @keyup.enter="handleSubmit"
                    />

                    <div
                        v-if="isMedia"
                        class="flex h-9 shrink-0 items-center gap-1.5 border-r border-zinc-800 bg-zinc-800/30 px-2"
                    >
                        <span
                            class="select-none text-[9px] font-bold text-zinc-500"
                            :class="{ 'text-red-400': isTimeInvalid }"
                        >
                            في
                        </span>
                        <input
                            v-model="formattedNodeTime"
                            type="text"
                            class="w-16 bg-transparent text-center font-mono text-[10px] focus:outline-none"
                            :class="isTimeInvalid ? 'text-red-400' : 'text-emerald-400'"
                            placeholder="00:00"
                            title="الوقت (00:00:00)"
                        />
                    </div>
                </div>

                <div
                    v-if="timeError"
                    class="mb-2 rounded-md border border-red-500/30 bg-red-950/20 px-1 py-1 text-center text-[9px] font-bold text-red-400"
                >
                    {{ timeError }}
                </div>

                <div
                    v-if="insertError"
                    role="alert"
                    class="mb-2 rounded-md border border-red-500/40 bg-red-950/40 px-2 py-1.5 text-center text-[10px] font-bold text-red-300"
                >
                    {{ insertError }}
                </div>

                <div class="flex gap-2">
                    <button
                        type="button"
                        :disabled="isTimeInvalid || isSubmitting || !nodeTitle"
                        class="flex-1 rounded py-1.5 text-[10px] font-bold text-white transition-all"
                        :class="
                            isTimeInvalid || isSubmitting || !nodeTitle
                                ? 'cursor-not-allowed bg-zinc-700 opacity-50'
                                : 'bg-emerald-600 hover:bg-emerald-500'
                        "
                        @click="handleSubmit"
                    >
                        {{ isSubmitting ? 'جارٍ الإضافة...' : 'تأكيد الإضافة' }}
                    </button>
                    <button
                        type="button"
                        class="rounded bg-zinc-700 px-3 py-1.5 text-[10px] font-bold text-white transition-colors hover:bg-zinc-600"
                        @click="selectedType = null"
                    >
                        رجوع
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>
