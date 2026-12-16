<script setup lang="ts">
// ─── Editor pane ──────────────────────────────────────────────────────
// The practical Rust editor: a textarea bound to the editor store, node
// metadata, the integrated media player and the media segment tools.

import { router } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import { useEditorStore, type SaveMode } from '../../composables/editorStore';
import { useMediaStore, type MediaSegment } from '../../composables/mediaStore';
import { failureMessage, requestJson } from '../../composables/studioApi';
import type { ContentNode, ContentNodeType, StudioEntity } from '../../composables/studioContracts';
import { STUDIO_MEDIA_DELETED_PROPS } from '../../composables/studioMediaDeletion';
import { isStudioLockableNodeId } from '../../composables/studioLock';

const props = withDefaults(
    defineProps<{
        entity: StudioEntity;
        contentNode?: ContentNode | null;
        saveMode?: SaveMode;
        changeSummary?: string;
        defaultNodeType?: ContentNodeType | null;
    }>(),
    {
        contentNode: null,
        saveMode: 'autosave',
        changeSummary: '',
        defaultNodeType: null,
    },
);

const emit = defineEmits<{
    navigate: [id: string];
    'navigate-full': [];
    'add-node': [payload: { type: ContentNodeType; title: string; time: number | null }];
    deleted: [];
    'update:saveMode': [mode: SaveMode];
    'update:changeSummary': [summary: string];
}>();

const editorStore = useEditorStore();
const mediaStore = useMediaStore();

const playerRef = ref<HTMLMediaElement | null>(null);
const isBusy = ref(false);
const segmentError = ref('');
const segmentMessage = ref('');

const isMedia = computed(() => props.entity.is_media);
const currentNode = computed(() => editorStore.currentContentNode);
const displayedNode = computed<ContentNode | null>(() => {
    const current = currentNode.value;
    const fromProps = props.contentNode;

    // Prefer the freshly reloaded prop for the node being edited, but never
    // let it mask a locally loaded ephemeral segment.
    if (current && fromProps && current.id === fromProps.id) {
        return fromProps;
    }

    return current ?? fromProps;
});
const isFullView = computed(() => currentNode.value?.id === 'full');
const isPersistedNode = computed(() => {
    const id = displayedNode.value?.id;

    return !!id && isStudioLockableNodeId(id);
});

const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

const mediaSourceUrl = computed<string | null>(() => {
    if (!isMedia.value) {
        return null;
    }

    if (props.entity.stream_url) {
        return props.entity.stream_url;
    }

    if (!props.entity.file_path) {
        return null;
    }

    return `/stream/${props.entity.entity_type}/${encodePath(props.entity.file_path)}`;
});

const contentModel = computed({
    get: () => editorStore.content,
    set: (value: string) => editorStore.updateContent(value),
});

const nodeTitleModel = computed({
    get: () => currentNode.value?.title ?? '',
    set: (value: string) => editorStore.setTitle(value),
});

const changeSummaryModel = computed({
    get: () => props.changeSummary,
    set: (value: string) => emit('update:changeSummary', value),
});

const onSaveModeChange = (event: Event): void => {
    const value = (event.target as HTMLSelectElement).value;
    emit('update:saveMode', value === 'milestone' ? 'milestone' : 'autosave');
};

// ─── Player ↔ media store ────────────────────────────────────────────────

const handleTimeUpdate = (): void => {
    const player = playerRef.value;

    if (!player) {
        return;
    }

    mediaStore.setCurrentTime(player.currentTime);
};

const handleLoadedMetadata = (): void => {
    const player = playerRef.value;

    if (!player) {
        return;
    }

    mediaStore.setDuration(player.duration);
};

watch(
    () => mediaStore.seekRequest,
    (request) => {
        const player = playerRef.value;

        if (!player || !request) {
            return;
        }

        const time = Number(request.time);

        if (!Number.isFinite(time)) {
            return;
        }

        try {
            player.currentTime = Math.max(0, time);
        } catch {
            // The player may not have loaded its metadata yet; the next seek will apply.
        }
    },
);

// ─── Media segment fields ────────────────────────────────────────────────

const editTitle = ref('');
const editStart = ref('');
const editEnd = ref('');

const secondsFromMs = (value: number | null | undefined): string =>
    value === null || value === undefined ? '' : String(Math.round(value / 100) / 10);

watch(
    () => props.contentNode,
    (node) => {
        if (!node || node.id === 'full') {
            return;
        }

        editTitle.value = node.title ?? '';
        editStart.value = secondsFromMs(node.start_ms);
        editEnd.value = secondsFromMs(node.end_ms);
    },
    { immediate: true },
);

watch(
    () => [props.contentNode?.start_ms, props.contentNode?.end_ms],
    () => {
        editStart.value = secondsFromMs(props.contentNode?.start_ms);
        editEnd.value = secondsFromMs(props.contentNode?.end_ms);
    },
);

const reloadStudioProps = (): void => {
    router.reload({ only: [...STUDIO_MEDIA_DELETED_PROPS] });
};

const updateSegment = async (): Promise<void> => {
    const node = displayedNode.value;

    if (!node || !isPersistedNode.value) {
        return;
    }

    isBusy.value = true;
    segmentError.value = '';
    segmentMessage.value = '';

    try {
        await requestJson(`/api/segments/${encodeURIComponent(node.id)}`, {
            method: 'PUT',
            body: {
                entity_id: props.entity.id,
                entity_type: props.entity.entity_type,
                title: editTitle.value || undefined,
                start_time: editStart.value === '' ? undefined : Number(editStart.value),
                end_time: editEnd.value === '' ? undefined : Number(editEnd.value),
            },
        });
        segmentMessage.value = 'تم تحديث المقطع.';
        reloadStudioProps();
    } catch (error) {
        segmentError.value = failureMessage(error);
    } finally {
        isBusy.value = false;
    }
};

const deleteSegment = async (): Promise<void> => {
    const node = displayedNode.value;

    if (!node || !isPersistedNode.value) {
        return;
    }

    const confirmed = await confirmAction({
        title: 'حذف المقطع',
        message: `هل تريد حذف «${node.title ?? 'المقطع'}»؟`,
        confirmLabel: 'حذف',
    });

    if (!confirmed) {
        return;
    }

    isBusy.value = true;
    segmentError.value = '';
    segmentMessage.value = '';

    try {
        await requestJson(`/api/segments/${encodeURIComponent(node.id)}`, {
            method: 'DELETE',
            body: {
                entity_id: props.entity.id,
                entity_type: props.entity.entity_type,
            },
        });
        emit('deleted');
    } catch (error) {
        segmentError.value = failureMessage(error);
    } finally {
        isBusy.value = false;
    }
};

const newTitle = ref('');
const newStart = ref('');
const newEnd = ref('');

const createSegment = async (): Promise<void> => {
    if (!newTitle.value.trim()) {
        segmentError.value = 'عنوان المقطع مطلوب.';

        return;
    }

    isBusy.value = true;
    segmentError.value = '';
    segmentMessage.value = '';

    try {
        await requestJson('/api/segments', {
            method: 'POST',
            body: {
                entity_id: props.entity.id,
                entity_type: props.entity.entity_type,
                title: newTitle.value.trim(),
                start_time: newStart.value === '' ? undefined : Number(newStart.value),
                end_time: newEnd.value === '' ? undefined : Number(newEnd.value),
            },
        });
        newTitle.value = '';
        newStart.value = '';
        newEnd.value = '';
        segmentMessage.value = 'تم إنشاء المقطع.';
        reloadStudioProps();
    } catch (error) {
        segmentError.value = failureMessage(error);
    } finally {
        isBusy.value = false;
    }
};

const openSegment = (segment: MediaSegment): void => {
    const id = segment.id ?? segment.slug;

    if (id === undefined || id === null || id === '') {
        return;
    }

    emit('navigate', String(id));
};

const addAtPlayhead = (): void => {
    if (!props.defaultNodeType) {
        return;
    }

    const time = Number(mediaStore.currentTime) || 0;

    emit('add-node', {
        type: props.defaultNodeType,
        title: `عقدة عند ${mediaStore.formatTime(time)}`,
        time,
    });
};
</script>

<template>
    <div class="flex h-full flex-col overflow-hidden bg-[#1b1b1b] text-gray-200">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 px-4 py-2">
            <div class="flex items-center gap-2 text-[11px]">
                <span class="font-black text-white">
                    {{ isFullView ? 'محرر العرض الكامل' : 'محرر العقدة' }}
                </span>
                <span
                    v-if="isFullView"
                    class="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[9px] font-bold text-amber-400"
                >
                    كامل المحتوى
                </span>
                <span
                    v-else-if="currentNode"
                    class="rounded-full border border-white/10 px-2 py-0.5 text-[9px] text-gray-400"
                >
                    {{ currentNode.node_type ?? 'عقدة' }}
                </span>
            </div>

            <div class="flex items-center gap-2 text-[11px] font-bold">
                <select
                    :value="saveMode"
                    class="rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-gray-200 outline-none focus:border-emerald-500/50"
                    aria-label="نمط الحفظ"
                    @change="onSaveModeChange"
                >
                    <option value="autosave">حفظ تلقائي</option>
                    <option value="milestone">نقطة حفظ كبرى</option>
                </select>
                <button
                    type="button"
                    class="rounded-lg border border-white/10 px-2 py-1 text-gray-300 transition hover:border-white/30 hover:text-white"
                    @click="emit('navigate-full')"
                >
                    العرض الكامل
                </button>
            </div>
        </div>

        <div class="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            <div v-if="!isFullView && displayedNode" class="space-y-2">
                <input
                    v-model="nodeTitleModel"
                    class="w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs text-[#ededec] outline-none focus:border-emerald-500/50"
                    placeholder="عنوان العقدة"
                />
                <div class="flex flex-wrap items-center gap-3 text-[10px] text-gray-500">
                    <span>{{ displayedNode.node_type ?? 'عقدة' }}</span>
                    <span>·</span>
                    <span>{{ displayedNode.word_count ?? 0 }} كلمة</span>
                    <span>·</span>
                    <span>{{ displayedNode.char_count ?? 0 }} حرف</span>
                    <span>·</span>
                    <span dir="ltr">{{ displayedNode.content_hash ?? 'بلا بصمة' }}</span>
                </div>
            </div>

            <!-- Integrated media player -->
            <section v-if="isMedia" class="space-y-2 rounded-xl border border-white/10 bg-black/30 p-3">
                <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-gray-400">
                    <span class="flex items-center gap-2">
                        المشغل
                        <button
                            type="button"
                            class="rounded border border-white/10 px-1.5 py-0.5 text-[9px] font-bold text-gray-400 transition hover:border-white/30 hover:text-white"
                            @click="mediaStore.setOpen(!mediaStore.isOpen)"
                        >
                            {{ mediaStore.isOpen ? 'إخفاء' : 'إظهار' }}
                        </button>
                    </span>
                    <span class="font-mono" dir="ltr">
                        {{ mediaStore.formatTime(mediaStore.currentTime) }} /
                        {{ mediaStore.formatTime(mediaStore.mediaDuration) }}
                    </span>
                </div>

                <audio
                    v-if="entity.entity_type === 'audio'"
                    ref="playerRef"
                    v-show="mediaStore.isOpen"
                    :src="mediaSourceUrl ?? undefined"
                    controls
                    class="w-full"
                    @timeupdate="handleTimeUpdate"
                    @loadedmetadata="handleLoadedMetadata"
                ></audio>
                <video
                    v-else-if="entity.entity_type === 'video'"
                    ref="playerRef"
                    v-show="mediaStore.isOpen"
                    :src="mediaSourceUrl ?? undefined"
                    controls
                    class="max-h-72 w-full rounded-lg bg-black"
                    @timeupdate="handleTimeUpdate"
                    @loadedmetadata="handleLoadedMetadata"
                ></video>

                <p
                    v-if="!mediaSourceUrl"
                    class="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-gray-500"
                >
                    لا يوجد ملف وسائط مرتبط بهذا الكيان.
                </p>

                <div v-if="mediaStore.segments.length" class="max-h-36 space-y-1 overflow-y-auto">
                    <button
                        v-for="segment in mediaStore.segments"
                        :key="String(segment.id ?? segment.slug ?? segment.title)"
                        type="button"
                        class="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-right text-[11px] text-gray-400 transition hover:bg-white/5 hover:text-white"
                        @click="openSegment(segment)"
                    >
                        <span class="truncate">{{ segment.label ?? segment.title ?? 'مقطع غير مسمى' }}</span>
                        <span class="shrink-0 font-mono text-[9px] text-gray-500" dir="ltr">
                            {{ mediaStore.formatTime(segment.start) }}
                        </span>
                    </button>
                </div>

                <button
                    type="button"
                    :disabled="!defaultNodeType"
                    class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-[10px] font-bold text-emerald-400 transition hover:border-emerald-500/50 disabled:opacity-40"
                    @click="addAtPlayhead"
                >
                    إضافة عند موضع التشغيل
                </button>
            </section>

            <textarea
                v-model="contentModel"
                class="w-full rounded-xl border border-white/10 bg-black/35 p-3 font-mono text-xs leading-7 text-gray-300 outline-none focus:border-emerald-500/50"
                rows="16"
                dir="auto"
                placeholder="محتوى العقدة..."
            ></textarea>

            <input
                v-model="changeSummaryModel"
                class="w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs text-[#ededec] outline-none focus:border-emerald-500/50"
                placeholder="ملخص التغيير (اختياري)"
            />

            <!-- Media segment tools -->
            <section v-if="isMedia" class="space-y-3 rounded-xl border border-white/10 bg-black/20 p-3">
                <template v-if="!isFullView && isPersistedNode">
                    <h3 class="text-[11px] font-black text-white">تعديل المقطع الحالي</h3>
                    <div class="grid gap-2 sm:grid-cols-4">
                        <input
                            v-model="editTitle"
                            class="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-gray-200 outline-none focus:border-amber-500/50"
                            placeholder="عنوان المقطع"
                        />
                        <input
                            v-model="editStart"
                            type="number"
                            min="0"
                            step="0.1"
                            class="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-gray-200 outline-none focus:border-amber-500/50"
                            placeholder="البداية"
                        />
                        <input
                            v-model="editEnd"
                            type="number"
                            min="0"
                            step="0.1"
                            class="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-gray-200 outline-none focus:border-amber-500/50"
                            placeholder="النهاية"
                        />
                        <div class="flex gap-2">
                            <button
                                type="button"
                                :disabled="isBusy || !isPersistedNode"
                                class="flex-1 rounded-lg border border-amber-500/20 text-[11px] font-bold text-amber-400 transition hover:border-amber-500/50 disabled:opacity-50"
                                @click="updateSegment"
                            >
                                تحديث
                            </button>
                            <button
                                type="button"
                                :disabled="isBusy || !isPersistedNode"
                                class="flex-1 rounded-lg border border-red-500/20 text-[11px] font-bold text-red-400 transition hover:border-red-500/50 disabled:opacity-50"
                                @click="deleteSegment"
                            >
                                حذف
                            </button>
                        </div>
                    </div>
                </template>

                <h3 class="text-[11px] font-black text-white">مقطع جديد</h3>
                <div class="grid gap-2 sm:grid-cols-4">
                    <input
                        v-model="newTitle"
                        class="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-gray-200 outline-none focus:border-sky-500/50"
                        placeholder="عنوان المقطع"
                    />
                    <input
                        v-model="newStart"
                        type="number"
                        min="0"
                        step="0.1"
                        class="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-gray-200 outline-none focus:border-sky-500/50"
                        placeholder="البداية"
                    />
                    <input
                        v-model="newEnd"
                        type="number"
                        min="0"
                        step="0.1"
                        class="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-[11px] text-gray-200 outline-none focus:border-sky-500/50"
                        placeholder="النهاية"
                    />
                    <button
                        type="button"
                        :disabled="isBusy"
                        class="rounded-lg border border-sky-500/20 text-[11px] font-bold text-sky-400 transition hover:border-sky-500/50 disabled:opacity-50"
                        @click="createSegment"
                    >
                        إنشاء المقطع
                    </button>
                </div>

                <p v-if="segmentError" class="text-[11px] font-bold text-red-400">{{ segmentError }}</p>
                <p v-if="segmentMessage" class="text-[11px] font-bold text-emerald-400">{{ segmentMessage }}</p>
            </section>
        </div>
    </div>
</template>
