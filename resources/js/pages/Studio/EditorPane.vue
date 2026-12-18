<script setup lang="ts">
// ─── Editor pane ──────────────────────────────────────────────────────
// The practical Rust editor: the Tiptap surface bound to the editor store,
// node metadata, the integrated media player and the media segment tools.

import { router } from '@inertiajs/vue3';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import { useEditorStore, type SaveMode } from '../../composables/editorStore';
import { useMediaStore, type MediaSegment } from '../../composables/mediaStore';
import { buildPlayerSource } from '../../composables/playerSource';
import { failureMessage, requestJson } from '../../composables/studioApi';
import type { ContentNode, ContentNodeType, StudioEntity } from '../../composables/studioContracts';
import { STUDIO_MEDIA_DELETED_PROPS } from '../../composables/studioMediaDeletion';
import { EDITOR_UPLOAD_ERROR_EVENT } from '../../components/editor/drag/DragAndDropExtension';
import FootnoteEditor from '../../components/editor/footnotes/FootnoteEditor.vue';
import EditorSurface from '../../components/editor/EditorSurface.vue';
import EditorToolbar from '../../components/editor/toolbar/EditorToolbar.vue';
import MediaPlayer from '../../components/player/MediaPlayer.vue';
import AudioSegmentEditor from '../../components/player/segments/AudioSegmentEditor.vue';
import type { SegmentCreatePayload } from '../../components/player/segments/segmentEditor';
import VideoSceneEditor from '../../components/player/segments/VideoSceneEditor.vue';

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
    deleted: [segment: MediaSegment];
    'update:saveMode': [mode: SaveMode];
    'update:changeSummary': [summary: string];
}>();

const editorStore = useEditorStore();
const mediaStore = useMediaStore();

const segmentError = ref('');
const segmentMessage = ref('');
const uploadError = ref('');

interface UploadErrorDetail {
    message?: string;
}

const onUploadError = (event: Event): void => {
    const detail = (event as CustomEvent<UploadErrorDetail>).detail;
    uploadError.value = detail?.message || 'تعذر رفع الملف.';
};

onMounted(() => window.addEventListener(EDITOR_UPLOAD_ERROR_EVENT, onUploadError));
onBeforeUnmount(() => window.removeEventListener(EDITOR_UPLOAD_ERROR_EVENT, onUploadError));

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

const mediaType = computed<'audio' | 'video'>(() => (props.entity.entity_type === 'video' ? 'video' : 'audio'));

const mediaSource = computed(() =>
    buildPlayerSource({
        media: { stream_url: props.entity.stream_url, file_path: props.entity.file_path },
        type: mediaType.value,
    }),
);

const mediaDuration = computed<number>(() => {
    if (mediaStore.mediaDuration > 0) {
        return mediaStore.mediaDuration;
    }

    return props.entity.duration_ms !== null && props.entity.duration_ms !== undefined
        ? props.entity.duration_ms / 1000
        : 0;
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

// ─── Media segments ─────────────────────────────────────────────────────

const reloadStudioProps = (): void => {
    router.reload({ only: [...STUDIO_MEDIA_DELETED_PROPS] });
};

const handlePlayerAddSegment = (payload: { start: number; title: string }): void => {
    if (!props.defaultNodeType) {
        segmentError.value = 'نوع العقدة غير متاح.';

        return;
    }

    segmentError.value = '';
    emit('add-node', { type: props.defaultNodeType, title: payload.title, time: payload.start });
};

const handlePlayerUpdateSegment = async (segment: MediaSegment): Promise<void> => {
    if (segment.id === undefined || segment.id === null) {
        segmentError.value = 'لا يمكن تعديل مقطع غير محفوظ بعد.';

        return;
    }

    segmentError.value = '';
    segmentMessage.value = '';

    try {
        await requestJson(`/api/segments/${encodeURIComponent(String(segment.id))}`, {
            method: 'PUT',
            body: {
                entity_id: props.entity.id,
                entity_type: props.entity.entity_type,
                title: segment.title ?? segment.label ?? undefined,
                start_time: segment.start === undefined || segment.start === null ? undefined : Number(segment.start),
                end_time: segment.end === undefined || segment.end === null ? undefined : Number(segment.end),
            },
        });
        segmentMessage.value = 'تم تحديث المقطع.';
        reloadStudioProps();
    } catch (error) {
        segmentError.value = failureMessage(error);
    }
};

const handlePlayerDeleteSegment = async (segment: MediaSegment): Promise<void> => {
    if (segment.id === undefined || segment.id === null) {
        segmentError.value = 'لا يمكن حذف مقطع غير محفوظ بعد.';

        return;
    }

    const confirmed = await confirmAction({
        title: 'حذف المقطع',
        message: `هل تريد حذف «${segment.title ?? segment.label ?? 'المقطع'}»؟`,
        confirmLabel: 'حذف',
    });

    if (!confirmed) {
        return;
    }

    segmentError.value = '';
    segmentMessage.value = '';

    try {
        await requestJson(`/api/segments/${encodeURIComponent(String(segment.id))}`, {
            method: 'DELETE',
            body: {
                entity_id: props.entity.id,
                entity_type: props.entity.entity_type,
            },
        });
        mediaStore.removeSegment(segment.id);
        emit('deleted', segment);
    } catch (error) {
        segmentError.value = failureMessage(error);
    }
};

const handlePlayerSegmentChange = (segment: MediaSegment): void => {
    const id = segment.id ?? segment.slug;

    if (id === undefined || id === null || id === '') {
        return;
    }

    emit('navigate', String(id));
};

const handleSegmentCreate = async (payload: SegmentCreatePayload): Promise<void> => {
    segmentError.value = '';
    segmentMessage.value = '';

    try {
        await requestJson('/api/segments', {
            method: 'POST',
            body: {
                entity_id: props.entity.id,
                entity_type: props.entity.entity_type,
                title: payload.title,
                start_time: payload.start,
                end_time: payload.end ?? undefined,
            },
        });
        segmentMessage.value = 'تم إنشاء المقطع.';
        reloadStudioProps();
    } catch (error) {
        segmentError.value = failureMessage(error);
    }
};

const handleSegmentSeek = (seconds: number): void => {
    mediaStore.requestSeek(seconds);
};

const handleSegmentOpen = (segment: MediaSegment): void => {
    const id = segment.id ?? segment.slug;

    if (id !== undefined && id !== null && id !== '') {
        emit('navigate', String(id));
    }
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

        <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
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

            <!-- Media player: the floating window hosts the playlist that owns segment editing -->
            <section v-if="isMedia" class="space-y-2">
                <MediaPlayer
                    :src="mediaSource.src"
                    :title="entity.title"
                    :type="mediaType"
                    :segments="mediaStore.segments"
                    :can-manage-segments="true"
                    :is-studio-context="true"
                    :duration-hint="
                        entity.duration_ms !== null && entity.duration_ms !== undefined
                            ? entity.duration_ms / 1000
                            : null
                    "
                    @add-segment="handlePlayerAddSegment"
                    @update-segment="handlePlayerUpdateSegment"
                    @delete-segment="handlePlayerDeleteSegment"
                    @segment-change="handlePlayerSegmentChange"
                    @navigate-full="emit('navigate-full')"
                />

                <p v-if="segmentError" class="text-[11px] font-bold text-red-400">{{ segmentError }}</p>
                <p v-if="segmentMessage" class="text-[11px] font-bold text-emerald-400">{{ segmentMessage }}</p>

                <details class="rounded-xl border border-white/10 bg-black/25" open>
                    <summary
                        class="cursor-pointer px-3 py-2 text-[10px] font-bold text-gray-400 transition hover:text-white"
                    >
                        محرر المقاطع
                    </summary>
                    <div class="p-2 pt-0">
                        <AudioSegmentEditor
                            v-if="mediaType === 'audio'"
                            :segments="mediaStore.segments"
                            :current-time="mediaStore.currentTime"
                            :duration="mediaDuration"
                            @create="handleSegmentCreate"
                            @update="handlePlayerUpdateSegment"
                            @delete="handlePlayerDeleteSegment"
                            @seek="handleSegmentSeek"
                            @open="handleSegmentOpen"
                        />
                        <VideoSceneEditor
                            v-else
                            :segments="mediaStore.segments"
                            :current-time="mediaStore.currentTime"
                            :duration="mediaDuration"
                            @create="handleSegmentCreate"
                            @update="handlePlayerUpdateSegment"
                            @delete="handlePlayerDeleteSegment"
                            @seek="handleSegmentSeek"
                            @open="handleSegmentOpen"
                        />
                    </div>
                </details>
            </section>

            <!-- Tiptap editor: the toolbar sits above the editable surface -->
            <p
                v-if="uploadError"
                class="flex items-center justify-between gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-[11px] font-bold text-red-400"
            >
                <span>{{ uploadError }}</span>
                <button type="button" aria-label="إغلاق" @click="uploadError = ''">✕</button>
            </p>

            <div
                class="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-black/35"
            >
                <EditorToolbar />
                <div class="min-h-0 flex-1 overflow-y-auto">
                    <EditorSurface
                        :key="displayedNode?.id ?? 'full'"
                        v-model="contentModel"
                        @navigate="(id: string) => emit('navigate', id)"
                    />
                </div>
            </div>

            <input
                v-model="changeSummaryModel"
                class="w-full rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs text-[#ededec] outline-none focus:border-emerald-500/50"
                placeholder="ملخص التغيير (اختياري)"
            />
        </div>

        <FootnoteEditor />
    </div>
</template>
