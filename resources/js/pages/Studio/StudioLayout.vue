<script setup lang="ts">
// ─── Studio layout ──────────────────────────────────────────────────────
// Full-screen RTL studio workspace: header, split editor/reference area and
// the version history overlay. It owns the document lifecycle, the node and
// document locks, and studio navigation.

import { Head, router } from '@inertiajs/vue3';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import { useDocumentLock } from '../../composables/documentLock';
import { useEditorStore, type SaveMode } from '../../composables/editorStore';
import type { ManuscriptVersionData } from '../../composables/manuscriptStore';
import type { EventRecordingData, RecordingSelection } from '../../composables/mediaContracts';
import { consumeMediaAutoplay, scheduleMediaAutoplay } from '../../composables/mediaAutoplay';
import { useMediaStore, type MediaSegment, type MediaType } from '../../composables/mediaStore';
import { STUDIO_VISIT_OPTIONS, studioVisitUrl } from '../../composables/studioNavigation';
import { reloadAfterMediaDeletion } from '../../composables/studioMediaDeletion';
import { isStudioLockableNodeId, resolveStudioLockNodeId, useStudioLock } from '../../composables/studioLock';
import {
    type ContentNode,
    type ContentNodeType,
    type NodeSummary,
    type NodeTypeOption,
    type StudioEntity,
    type StudioEntityType,
    type VersionSummary,
    type VisualMap,
} from '../../composables/studioContracts';
import { useEditorSave } from '../../composables/useEditorSave';
import { useStudioContentProcess } from '../../composables/useStudioContentProcess';
import { useVersionSummaries } from '../../composables/useVersionSummaries';

import DocumentLockStatus from './DocumentLockStatus.vue';
import EditorPane from './EditorPane.vue';
import FullViewSegments from './FullViewSegments.vue';
import ReferencePane from './ReferencePane.vue';
import SplitPane from './SplitPane.vue';
import StudioAddButton from './StudioAddButton.vue';
import StudioLockStatus from './StudioLockStatus.vue';
import VersionHistoryPanel from './VersionHistoryPanel.vue';

const props = defineProps<{
    entity: StudioEntity;
    nodes: NodeSummary[];
    content_node: ContentNode | null;
    editor_content: string;
    full_content: string;
    is_full_view: boolean;
    active_child_id: string | null;
    content_versions: VersionSummary[];
    content_versions_count: number;
    node_types: NodeTypeOption[];
    visual_map: VisualMap;
    manuscript?: ManuscriptVersionData | null;
    siblings?: ManuscriptVersionData[];
    event_recordings?: EventRecordingData[];
    title: string;
}>();

const store = useEditorStore();
const mediaStore = useMediaStore();
const { save: saveEditor } = useEditorSave({ autoStart: true });

const {
    acquire: acquireStudioLock,
    release: releaseStudioLock,
    stopHeartbeat: stopStudioLockHeartbeat,
    nodeId: lockedNodeId,
    isLocked: isStudioLockHeld,
} = useStudioLock();

const {
    acquire: acquireDocumentLock,
    release: releaseDocumentLock,
    stopHeartbeat: stopDocumentLockHeartbeat,
    isLocked: isDocumentLockHeld,
    lockToken: documentLockToken,
} = useDocumentLock();

const localFullView = ref(props.is_full_view);
const autoplay = ref(props.entity.is_media && consumeMediaAutoplay(props.entity.id));

watch(
    () => props.entity.id,
    (id) => {
        autoplay.value = props.entity.is_media && consumeMediaAutoplay(id);
    },
);
const lockReleaseError = ref<string | null>(null);
const insertionError = ref<string | null>(null);
const saveMode = ref<SaveMode>('autosave');
const changeSummary = ref('');
const isDropdownOpen = ref(false);
const searchQuery = ref('');
const searchInput = ref<HTMLInputElement | null>(null);
const isHistoryOpen = ref(false);

const ENTITY_PATH: Record<StudioEntityType, string> = {
    book: 'books',
    manuscript: 'manuscripts',
    audio: 'audios',
    video: 'videos',
};

const entityTitle = computed(() => {
    const subtitle = props.entity.subtitle?.trim();

    if (props.entity.is_media && subtitle) {
        return subtitle;
    }

    return props.entity.original_title?.trim() || props.entity.title;
});
const entityUrl = computed(() => `/${ENTITY_PATH[props.entity.entity_type] ?? 'dashboard'}/${props.entity.id}`);
const fullViewUrl = computed(() => studioVisitUrl(props.entity.entity_type, props.entity.slug));
const mediaType = computed<MediaType>(() => (props.entity.entity_type === 'video' ? 'video' : 'audio'));

// ─── Document loading ────────────────────────────────────────────────────

const seekToNode = (node: ContentNode | null): void => {
    if (!node || !props.entity.is_media || node.start_ms === null || node.start_ms === undefined) {
        return;
    }

    mediaStore.requestSeek(node.start_ms / 1000);
};

const mediaSegmentsFromNodes = (): MediaSegment[] =>
    props.nodes.map((node) => ({
        id: node.id,
        slug: node.slug,
        title: node.title,
        label: node.title,
        start: node.start_ms !== null ? node.start_ms / 1000 : undefined,
        end: node.end_ms !== null ? node.end_ms / 1000 : undefined,
    }));

const loadMediaDocument = (): void => {
    if (!props.entity.is_media) {
        return;
    }

    const activeSlug = mediaStore.activeSegmentSlug;
    mediaStore.loadMedia(
        {
            id: props.entity.id,
            title: props.entity.title,
            subtitle: props.entity.subtitle,
            copy_symbol: props.entity.copy_symbol,
            slug: props.entity.slug,
            entity_type: props.entity.entity_type,
            duration:
                props.entity.duration_ms !== null && props.entity.duration_ms !== undefined
                    ? props.entity.duration_ms / 1000
                    : undefined,
            stream_url: props.entity.stream_url ?? undefined,
        },
        mediaType.value,
        mediaSegmentsFromNodes(),
    );

    if (activeSlug && !mediaStore.segments.some((segment) => segment.slug === activeSlug)) {
        mediaStore.setActiveSegment(null);
    }
};

// ─── Lock lifecycle ─────────────────────────────────────────────────────

// Follows the loaded document, so local navigation switches the lock too.
const lockNodeId = computed(() =>
    resolveStudioLockNodeId({
        isFullView: localFullView.value,
        currentContentNodeId: store.currentContentNode?.id,
        contentNodeId: props.content_node?.id,
        activeChildId: props.active_child_id,
    }),
);

let lockSyncQueue: Promise<void> = Promise.resolve();
let requestedLockNodeId: string | null | undefined;
let isStudioUnmounted = false;

/**
 * Serializes lock transitions so the previous lock is always released before
 * the next node is acquired, and stale transitions are skipped.
 */
const syncStudioLock = (targetNodeId: string | null): void => {
    if (isStudioUnmounted || targetNodeId === requestedLockNodeId) {
        return;
    }

    requestedLockNodeId = targetNodeId;

    lockSyncQueue = lockSyncQueue
        .then(async () => {
            if (isStudioUnmounted || lockNodeId.value !== targetNodeId) {
                return;
            }

            if (!targetNodeId) {
                const released = await releaseStudioLock();
                lockReleaseError.value = released ? null : 'تعذر تحرير قفل الاستوديو.';

                return;
            }

            if (lockedNodeId.value === targetNodeId) {
                return;
            }

            const released = await releaseStudioLock();

            if (!released) {
                lockReleaseError.value = 'تعذر تحرير قفل الاستوديو.';

                return;
            }

            lockReleaseError.value = null;

            if (isStudioUnmounted || lockNodeId.value !== targetNodeId) {
                return;
            }

            await acquireStudioLock(targetNodeId);

            if (isStudioLockHeld.value) {
                lockReleaseError.value = null;
            }
        })
        .catch(() => {
            // Lock failures are surfaced through StudioLockStatus; keep the queue usable.
        });
};

watch(lockNodeId, (newNodeId, oldNodeId) => {
    if (newNodeId === oldNodeId) {
        return;
    }

    // Switching nodes invalidates the summaries currently held by the page props.
    isHistoryOpen.value = false;
    syncStudioLock(newNodeId);
});

const syncDocumentLock = async (): Promise<void> => {
    if (isStudioUnmounted) {
        return;
    }

    if (localFullView.value && props.entity.id) {
        if (isDocumentLockHeld.value) {
            return;
        }

        await acquireDocumentLock(props.entity.entity_type, props.entity.id);
        store.setDocumentLockToken(isDocumentLockHeld.value ? documentLockToken.value : null);

        return;
    }

    await releaseDocumentLock();
    store.setDocumentLockToken(null);
};

watch(localFullView, () => {
    void syncDocumentLock();
});

watch(documentLockToken, (token) => {
    store.setDocumentLockToken(token);
});

watch(
    () => props.visual_map,
    (visualMap) => {
        store.setResourceData({ ...store.resourceData, visual_map: visualMap });
    },
);

// ─── Page prop synchronization ──────────────────────────────────────────

const loadStudioDocument = (): void => {
    store.setResourceData({ visual_map: props.visual_map });

    if (props.is_full_view) {
        store.loadDocument(
            props.entity,
            { id: 'full', title: 'كامل المحتوى', content: props.editor_content },
            props.nodes,
            {},
        );
        store.fullContent = props.full_content;
        store.setBaseContentHashes(props.full_content);
    } else if (props.content_node) {
        const nodeContent = props.content_node.content ?? props.content_node.content_html ?? props.editor_content ?? '';
        store.loadDocument(props.entity, { ...props.content_node, content: nodeContent }, props.nodes, {});
        store.fullContent = props.full_content;
        store.setBaseContentHashes(props.full_content);
        seekToNode(props.content_node);
    }

    syncStudioLock(lockNodeId.value);
};

watch(
    () => props.is_full_view,
    (value) => {
        localFullView.value = value;

        if (store.hasUnsavedChanges) {
            return;
        }

        if (value) {
            store.loadDocument(
                props.entity,
                { id: 'full', title: 'كامل المحتوى', content: props.editor_content },
                props.nodes,
                {},
            );
            store.fullContent = props.full_content;
            store.setBaseContentHashes(props.full_content);

            return;
        }

        if (props.content_node) {
            const nodeContent =
                props.content_node.content ?? props.content_node.content_html ?? props.editor_content ?? '';
            store.loadDocument(props.entity, { ...props.content_node, content: nodeContent }, props.nodes, {});
            store.fullContent = props.full_content;
            store.setBaseContentHashes(props.full_content);
            seekToNode(props.content_node);
        }
    },
);

watch(
    () => props.active_child_id,
    (newId, oldId) => {
        if (newId === oldId || props.is_full_view) {
            return;
        }

        if (store.hasUnsavedChanges) {
            console.warn('[StudioLayout] Ignoring server node sync while local edits are unsaved');

            return;
        }

        const nodeToLoad = props.content_node;

        if (!nodeToLoad) {
            return;
        }

        const nodeContent = nodeToLoad.content ?? nodeToLoad.content_html ?? props.editor_content ?? '';
        store.loadDocument(props.entity, { ...nodeToLoad, content: nodeContent }, props.nodes, {});
        store.fullContent = props.full_content;
        store.setBaseContentHashes(props.full_content);
        seekToNode(nodeToLoad);

        if (props.entity.is_media) {
            mediaStore.setActiveSegment(nodeToLoad.slug ?? null);
        }
    },
);

watch(
    () => props.content_node?.title,
    (newTitle) => {
        if (!newTitle || !store.currentContentNode || store.currentContentNode.title === newTitle) {
            return;
        }

        if (store.hasUnsavedChanges) {
            console.warn('[StudioLayout] Ignoring server title sync while local edits are unsaved');

            return;
        }

        store.currentContentNode.title = newTitle;
        store.savedTitleSnapshot = newTitle;
    },
);

watch(
    () => props.editor_content,
    (newContent) => {
        if (newContent === undefined || store.content === newContent) {
            return;
        }

        if (store.hasUnsavedChanges) {
            console.warn('[StudioLayout] Ignoring server content sync while local edits are unsaved');

            return;
        }

        store.updateContent(newContent);

        if (store.currentContentNode) {
            store.currentContentNode.content = newContent;
            store.currentContentNode.content_html = newContent;
        }

        store.savedContentSnapshot = newContent;
    },
);

watch(
    () => props.full_content,
    (newFullContent) => {
        if (newFullContent === undefined) {
            return;
        }

        // Keep the local snapshot/hashes while the user is editing Full View;
        // otherwise a server prop refresh would defeat the stale-write guard.
        if (store.hasUnsavedChanges && store.currentContentNode?.id === 'full') {
            return;
        }

        store.fullContent = newFullContent;
        store.setBaseContentHashes(newFullContent);
    },
);

watch(
    () => [props.entity.slug, props.entity.entity_type] as const,
    ([newSlug, newType], [oldSlug, oldType]) => {
        if (newSlug === oldSlug && newType === oldType) {
            return;
        }

        if (store.hasUnsavedChanges) {
            console.warn('[StudioLayout] Ignoring entity/type change while local edits are unsaved');

            return;
        }

        store.setEditorMode(newType);
        mediaStore.setActiveSegment(null);
        loadStudioDocument();
        loadMediaDocument();
        void syncDocumentLock();
    },
);

watch(
    () => props.nodes,
    () => {
        loadMediaDocument();
    },
);

// ─── Version history ────────────────────────────────────────────────────

const isHistoryDisabled = computed(
    () => localFullView.value || !store.currentContentNode || store.currentContentNode.id === 'full',
);

watch(isHistoryDisabled, (disabled) => {
    if (disabled) {
        isHistoryOpen.value = false;
    }
});

const {
    versions: historyVersions,
    count: historyCount,
    isLoading: isHistoryLoading,
    error: historyError,
    load: loadHistorySummaries,
} = useVersionSummaries({
    type: computed(() => props.entity.entity_type),
    slug: computed(() => props.entity.slug),
    nodeId: lockNodeId,
    initialVersions: computed(() => props.content_versions),
    initialCount: computed(() => props.content_versions_count),
});

const toggleHistory = async (): Promise<void> => {
    if (isHistoryDisabled.value) {
        return;
    }

    if (isHistoryOpen.value) {
        isHistoryOpen.value = false;

        return;
    }

    const requestedNodeId = lockNodeId.value;

    await loadHistorySummaries();

    if (!isHistoryDisabled.value && requestedNodeId === lockNodeId.value) {
        isHistoryOpen.value = true;
    }
};

const closeHistory = (): void => {
    isHistoryOpen.value = false;
};

const handleVersionRestored = (): void => {
    isHistoryOpen.value = false;
    router.reload({
        only: ['content_node', 'editor_content', 'full_content', 'content_versions', 'content_versions_count'],
    });
};

// ─── Saving ─────────────────────────────────────────────────────────────

const isEphemeralDocument = computed(() => {
    const node = store.currentContentNode;

    if (!node) {
        return false;
    }

    if (node.isEphemeral === true) {
        return true;
    }

    return node.id !== 'full' && !isStudioLockableNodeId(node.id);
});

const saveStatusColor = computed(() => {
    if (store.lastSaveIsError) {
        return 'text-red-400';
    }

    if (store.isSaving) {
        return 'text-yellow-500';
    }

    return 'text-green-500';
});

const isSaveDisabled = computed(() => isEphemeralDocument.value || (localFullView.value && !isDocumentLockHeld.value));

const saveStatusText = computed(() => {
    if (isEphemeralDocument.value) {
        return 'عقدة مؤقتة — غير قابلة للحفظ';
    }

    if (store.isSaving) {
        return 'جاري الحفظ...';
    }

    return store.lastSaveMessage || 'محفوظ';
});

const saveDocument = async (mode: SaveMode = saveMode.value): Promise<void> => {
    if (isSaveDisabled.value) {
        return;
    }

    const saved = await saveEditor({ mode, summary: changeSummary.value.trim() || undefined });

    if (!saved) {
        return;
    }

    changeSummary.value = '';

    if (mode === 'milestone') {
        router.reload({ only: ['content_versions', 'content_versions_count'] });
    }
};

const handleGlobalKeydown = (event: KeyboardEvent): void => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveDocument('milestone');
    }
};

// ─── Navigation ─────────────────────────────────────────────────────────

const flushPendingSave = async (): Promise<boolean> => {
    if (store.inFlightSave) {
        await store.inFlightSave;
    }

    if (!store.hasUnsavedChanges) {
        return true;
    }

    return await store.save({ mode: 'autosave', silent: true });
};

const flushBeforeNavigation = async (): Promise<boolean> => {
    if (!store.hasUnsavedChanges && !store.inFlightSave) {
        return true;
    }

    const saved = await flushPendingSave();

    if (saved) {
        return true;
    }

    const discard = await confirmAction({
        title: 'تعديلات غير محفوظة',
        message: 'تعذر حفظ التعديلات الحالية. هل تريد المتابعة وفقدانها؟',
        confirmLabel: 'متابعة',
    });

    if (discard) {
        // Accept the loss locally so the incoming node props are allowed to load.
        store.savedContentSnapshot = store.content;
        store.savedTitleSnapshot = store.currentContentNode?.title ?? '';
    }

    return discard;
};

const navigateToEntity = async (): Promise<void> => {
    if (!(await flushBeforeNavigation())) {
        return;
    }

    router.get(entityUrl.value);
};

const selectRecording = async (recording: RecordingSelection): Promise<void> => {
    if (!props.entity.is_media || recording.id === props.entity.id) {
        return;
    }

    if (!(await flushBeforeNavigation())) {
        return;
    }

    scheduleMediaAutoplay(recording.id);
    router.get(studioVisitUrl(props.entity.entity_type, recording.slug));
};

function cockpitReturnTarget(): string | null {
    if (typeof window === 'undefined') {
        return null;
    }

    const target = new URLSearchParams(window.location.search).get('return_to');

    if (!target || target.length > 2048 || !target.startsWith('/superadmin/dashboard')) {
        return null;
    }

    const next = target.charAt('/superadmin/dashboard'.length);

    return next === '' || next === '?' || next === '#' ? target : null;
}

const navigateBack = async (): Promise<void> => {
    if (!(await flushBeforeNavigation())) {
        return;
    }

    const target = cockpitReturnTarget();

    if (target) {
        router.visit(target, { replace: true });
        return;
    }

    router.get(entityUrl.value);
};

const navigateToFull = async (): Promise<void> => {
    if (!(await flushBeforeNavigation())) {
        return;
    }

    router.get(fullViewUrl.value, {}, STUDIO_VISIT_OPTIONS);
};

// ─── Node dropdown ──────────────────────────────────────────────────────

interface StudioDropdownNode {
    id: string;
    slug?: string;
    title: string;
    start?: number;
    depth?: number;
    isEphemeral: boolean;
}

const toggleDropdown = async (): Promise<void> => {
    isDropdownOpen.value = !isDropdownOpen.value;

    if (isDropdownOpen.value) {
        searchQuery.value = '';
        await nextTick();
        searchInput.value?.focus();
    }
};

const availableNodes = computed<StudioDropdownNode[]>(() => {
    const fromProps: StudioDropdownNode[] = props.nodes.map((node) => ({
        id: node.id,
        slug: node.slug,
        title: node.title || 'بدون عنوان',
        start: node.start_ms !== null ? node.start_ms / 1000 : undefined,
        depth: node.depth,
        isEphemeral: false,
    }));

    const known = new Set<string>();

    for (const node of fromProps) {
        known.add(node.id);

        if (node.slug) {
            known.add(node.slug);
        }
    }

    const ephemeral: StudioDropdownNode[] = mediaStore.segments
        .filter((segment) => segment.isEphemeral === true || !isStudioLockableNodeId(segment.id ?? segment.slug))
        .filter((segment) => {
            const identifier = String(segment.id ?? segment.slug ?? '');

            return !known.has(identifier) && !(segment.slug && known.has(segment.slug));
        })
        .map((segment) => ({
            id: String(segment.id ?? segment.slug ?? ''),
            slug: segment.slug,
            title: segment.label ?? segment.title ?? 'مقطع غير مسمى',
            start: segment.start !== undefined ? Number(segment.start) || 0 : undefined,
            isEphemeral: true,
        }));

    const unified = [...fromProps, ...ephemeral];

    if (props.entity.is_media) {
        unified.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
    }

    if (!searchQuery.value) {
        return unified;
    }

    const query = searchQuery.value.toLowerCase();

    return unified.filter((node) => node.title.toLowerCase().includes(query));
});

const specificNodeTitle = computed(() => {
    if (store.currentContentNode?.id === 'full') {
        return 'عرض مقطع محدد';
    }

    const active = availableNodes.value.find(
        (node) =>
            (mediaStore.activeSegmentSlug && node.slug === mediaStore.activeSegmentSlug) ||
            (props.active_child_id && (node.id === props.active_child_id || node.slug === props.active_child_id)),
    );

    return active?.title || store.currentContentNode?.title || 'المقطع الحالي';
});

const navigateToNode = async (node: StudioDropdownNode): Promise<void> => {
    isDropdownOpen.value = false;

    if (!(await flushBeforeNavigation())) {
        return;
    }

    // Local media segments have no server-owned document of their own.
    if (node.isEphemeral) {
        localFullView.value = false;
        store.loadDocument(
            props.entity,
            {
                id: node.id || node.slug || 'ephemeral',
                slug: node.slug,
                title: node.title,
                content: '',
                start_ms: node.start !== undefined ? Math.round(node.start * 1000) : null,
                isEphemeral: true,
            },
            props.nodes,
            {},
        );

        if (node.start !== undefined) {
            mediaStore.requestSeek(node.start);
        }

        if (node.slug) {
            mediaStore.setActiveSegment(node.slug);
        }

        return;
    }

    router.get(studioVisitUrl(props.entity.entity_type, props.entity.slug, node.id), {}, STUDIO_VISIT_OPTIONS);
};

const navigateToChild = async (id: string): Promise<void> => {
    const node = availableNodes.value.find((candidate) => candidate.id === id || candidate.slug === id);

    if (!node) {
        console.warn('[StudioLayout] Navigate request failed, node not found:', id);

        return;
    }

    await navigateToNode(node);
};

// ─── Node insertion / media deletion ────────────────────────────────────

const { insertNode } = useStudioContentProcess();

const handleInsertNode = async (payload: {
    type: ContentNodeType;
    title: string;
    time: number | null;
}): Promise<void> => {
    const result = await insertNode(payload.type, payload.title, payload.time);

    if (!result.ok) {
        insertionError.value = result.message ?? 'تعذر إضافة العقدة.';

        return;
    }

    insertionError.value = null;
};

const handleInsertedNode = (): void => {
    insertionError.value = null;
};

const setInsertionError = (message: string): void => {
    insertionError.value = message;
};

const handleMediaDeleted = (segment?: MediaSegment): void => {
    if (segment) {
        const activeChild = props.active_child_id;
        const activeNode = props.content_node;
        const deletedId = segment.id !== undefined && segment.id !== null ? String(segment.id) : null;
        const deletedSlug = segment.slug ?? null;
        const matchesActive =
            (activeChild !== null &&
                (activeChild === deletedId || (deletedSlug !== null && activeChild === deletedSlug))) ||
            (activeNode !== undefined &&
                activeNode !== null &&
                (String(activeNode.id) === deletedId || (deletedSlug !== null && activeNode.slug === deletedSlug)));

        if (matchesActive) {
            const deletedIndex = props.nodes.findIndex(
                (node) => String(node.id) === deletedId || (deletedSlug !== null && node.slug === deletedSlug),
            );
            const remaining = props.nodes.filter(
                (node) => String(node.id) !== deletedId && (deletedSlug === null || node.slug !== deletedSlug),
            );
            const next = remaining[Math.min(Math.max(deletedIndex, 0), remaining.length - 1)] ?? null;
            const target = studioVisitUrl(props.entity.entity_type, props.entity.slug, next?.id ?? null);

            router.get(target, {}, STUDIO_VISIT_OPTIONS);
            return;
        }
    }

    reloadAfterMediaDeletion(router);
};

// ─── Lifecycle ─────────────────────────────────────────────────────────

onMounted(() => {
    store.setEditorMode(props.entity.entity_type);
    // Player visibility is shared with other screens; reset it for the studio.
    mediaStore.setOpen(true);
    loadStudioDocument();
    loadMediaDocument();
    void syncDocumentLock();
    window.addEventListener('keydown', handleGlobalKeydown);
});

onUnmounted(() => {
    isStudioUnmounted = true;
    window.removeEventListener('keydown', handleGlobalKeydown);

    // Flush while the leases are still held, then release the leases after the save settles.
    void (async () => {
        try {
            await flushPendingSave();
        } finally {
            const released = await releaseStudioLock({ keepalive: true });

            if (!released) {
                console.warn('[StudioLayout] Failed to release the studio lock during teardown.');
            }

            stopStudioLockHeartbeat();
            await releaseDocumentLock({ keepalive: true });
            stopDocumentLockHeartbeat();
            store.setDocumentLockToken(null);
        }
    })();
});
</script>

<template>
    <Head :title="title" />

    <div class="flex h-screen w-screen flex-col overflow-hidden bg-gray-950 text-right font-sans" dir="rtl">
        <div
            v-if="lockReleaseError"
            role="alert"
            class="fixed bottom-4 left-4 z-[100] max-w-xs rounded-md border border-red-500/40 bg-red-950/90 px-3 py-2 text-[11px] text-red-200 shadow-lg"
        >
            {{ lockReleaseError }}
        </div>

        <div
            v-if="insertionError"
            role="alert"
            class="fixed bottom-4 right-4 z-[100] max-w-xs rounded-md border border-red-500/40 bg-red-950/90 px-3 py-2 text-[11px] text-red-200 shadow-lg"
        >
            {{ insertionError }}
        </div>

        <header
            class="z-[95] flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-gray-800 bg-[#1e1e1e] px-2 py-1.5 sm:gap-x-3 sm:px-4 md:h-12 md:flex-nowrap md:gap-3 md:py-0"
        >
            <div
                class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5 sm:gap-x-3 md:flex-nowrap md:gap-3"
            >
                <button
                    type="button"
                    data-test="studio-back"
                    class="flex shrink-0 items-center gap-1.5 rounded-md border border-gray-700 bg-gray-800/80 px-2 py-1 text-[11px] text-gray-300 transition-colors hover:bg-gray-700/80 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500/40 focus-visible:outline-none"
                    title="رجوع"
                    aria-label="رجوع"
                    @click="navigateBack"
                >
                    <svg
                        class="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        aria-hidden="true"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                    <span class="hidden sm:inline">رجوع</span>
                </button>

                <a
                    :href="entityUrl"
                    class="hidden shrink-0 items-center gap-1.5 text-[11px] text-gray-400 transition-colors hover:text-white sm:flex"
                    @click.prevent="navigateToEntity"
                >
                    <span
                        class="flex h-6 w-6 items-center justify-center rounded-md bg-lime-500 text-xs font-bold text-black"
                    >
                        ES
                    </span>
                    <span class="hidden font-bold tracking-wide sm:inline">صفحة الكيان</span>
                </a>

                <div class="hidden h-4 w-px bg-gray-700 md:block"></div>

                <span
                    class="hidden rounded border border-gray-700 bg-gray-800 px-1.5 py-0.5 text-[10px] text-gray-300 sm:inline-flex"
                >
                    {{ entity.label }}
                </span>

                <div class="flex min-w-[7.5rem] flex-1 flex-col sm:min-w-0 sm:flex-none">
                    <h1
                        class="max-w-full truncate text-sm font-medium text-white md:max-w-[200px] lg:max-w-md"
                        :title="entityTitle"
                    >
                        {{ entityTitle }}
                    </h1>
                </div>

                <StudioLockStatus />
                <DocumentLockStatus />

                <button
                    type="button"
                    class="inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                    :class="
                        isHistoryOpen
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                            : 'border-gray-700 bg-gray-800/80 text-gray-300 hover:bg-gray-700/80 hover:text-white'
                    "
                    :disabled="isHistoryDisabled || isHistoryLoading"
                    :title="isHistoryDisabled ? 'سجل النسخ متاح للعقدة المفردة فقط' : 'سجل النسخ'"
                    :aria-expanded="isHistoryOpen"
                    aria-controls="studio-history-panel"
                    aria-label="سجل النسخ"
                    @click="toggleHistory"
                >
                    <span
                        v-if="isHistoryLoading"
                        class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-500 border-t-transparent"
                        aria-hidden="true"
                    ></span>
                    <svg
                        v-else
                        class="h-3.5 w-3.5"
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
                    <span>السجل</span>
                    <span
                        v-if="historyCount > 0"
                        class="rounded-full bg-black/30 px-1.5 py-0.5 font-mono text-[9px] leading-none text-gray-300"
                    >
                        {{ historyCount }}
                    </span>
                </button>

                <StudioAddButton
                    :node-types="node_types"
                    :is-media="entity.is_media"
                    :duration-ms="entity.duration_ms"
                    :current-time="mediaStore.currentTime"
                    @insert-node="handleInsertedNode"
                    @error="setInsertionError"
                />
            </div>

            <div class="flex shrink-0 items-center gap-2 md:gap-3">
                <div class="hidden items-center gap-1 rounded-lg border border-gray-700 bg-gray-800 p-1 md:flex">
                    <a
                        :href="fullViewUrl"
                        class="flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] transition-all"
                        :class="
                            store.currentContentNode?.id === 'full'
                                ? 'bg-amber-500/10 font-bold text-amber-500 shadow-sm'
                                : 'text-gray-400 hover:bg-white/5 hover:text-white'
                        "
                        title="عرض كافة المحتوى مدمجاً"
                        @click.prevent="navigateToFull"
                    >
                        <svg
                            class="h-3.5 w-3.5"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            aria-hidden="true"
                        >
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                            <polyline points="14 2 14 8 20 8"></polyline>
                            <line x1="16" y1="13" x2="8" y2="13"></line>
                            <line x1="16" y1="17" x2="8" y2="17"></line>
                            <polyline points="10 9 9 9 8 9"></polyline>
                        </svg>
                        كامل المحتوى
                    </a>

                    <div class="h-3 w-px bg-gray-700"></div>

                    <div class="relative flex items-center">
                        <button
                            type="button"
                            class="flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] transition-all"
                            :class="
                                store.currentContentNode?.id !== 'full'
                                    ? 'bg-blue-500/10 font-bold text-blue-400 shadow-sm'
                                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
                            "
                            :title="
                                !is_full_view ? 'أنت في وضع التركيز على هذا المقطع' : 'الانتقال للتركيز على مقطع محدد'
                            "
                            @click="toggleDropdown"
                        >
                            <svg
                                class="h-3.5 w-3.5"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                aria-hidden="true"
                            >
                                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                                <circle cx="8.5" cy="8.5" r="1.5"></circle>
                                <polyline points="21 15 16 10 5 21"></polyline>
                            </svg>
                            <span class="max-w-40 truncate">{{ specificNodeTitle }}</span>
                            <svg
                                class="h-3 w-3 text-gray-500 transition-transform"
                                :class="{ 'rotate-180': isDropdownOpen }"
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
                            v-if="isDropdownOpen"
                            class="absolute right-0 top-full z-[60] mt-2 flex max-h-[80vh] w-64 flex-col overflow-hidden rounded-md border border-gray-700 bg-[#1e1e1e] shadow-xl"
                        >
                            <div class="border-b border-gray-700 bg-gray-800 px-2 py-2">
                                <input
                                    ref="searchInput"
                                    v-model="searchQuery"
                                    type="text"
                                    placeholder="ابحث عن مقطع..."
                                    class="w-full rounded border border-gray-600 bg-gray-900 px-2 py-1 text-[11px] text-gray-200 placeholder-gray-500 outline-none transition-all focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                                    @click.stop
                                />
                            </div>

                            <div class="flex-1 overflow-y-auto bg-[#1e1e1e] p-1">
                                <button
                                    v-for="node in availableNodes"
                                    :key="node.id || node.slug || node.title"
                                    type="button"
                                    class="group/item flex w-full items-center justify-between gap-3 rounded-lg border border-transparent px-3 py-2.5 text-right text-xs transition-all hover:bg-white/5"
                                    :class="
                                        node.slug === mediaStore.activeSegmentSlug || node.id === active_child_id
                                            ? 'border-amber-500/20 bg-amber-500/10 font-bold text-amber-500'
                                            : 'text-gray-300 hover:border-white/5'
                                    "
                                    @click="navigateToNode(node)"
                                >
                                    <div class="flex min-w-0 items-center gap-2">
                                        <span
                                            v-if="node.start !== undefined"
                                            class="rounded bg-white/5 px-1 font-mono text-[9px] text-gray-500 transition-colors group-hover/item:text-amber-500/70"
                                            dir="ltr"
                                        >
                                            {{ mediaStore.formatTime(node.start) }}
                                        </span>
                                        <span class="truncate">{{ node.title }}</span>
                                    </div>

                                    <span
                                        v-if="node.slug === mediaStore.activeSegmentSlug || node.id === active_child_id"
                                        class="text-amber-500"
                                    >
                                        <svg
                                            class="h-3.5 w-3.5"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="2.5"
                                            aria-hidden="true"
                                        >
                                            <polyline points="20 6 9 17 4 12"></polyline>
                                        </svg>
                                    </span>
                                </button>

                                <div
                                    v-if="availableNodes.length === 0"
                                    class="py-6 text-center text-xs italic text-gray-600"
                                >
                                    لا توجد مقاطع متاحة
                                </div>
                            </div>
                        </div>

                        <div
                            v-if="isDropdownOpen"
                            class="fixed inset-0 z-[55] cursor-default"
                            @click="isDropdownOpen = false"
                        ></div>
                    </div>
                </div>

                <span
                    class="mr-1 hidden items-center gap-1.5 border-r border-gray-800 pr-3 text-[10px] sm:flex"
                    :class="saveStatusColor"
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                >
                    <span class="h-1 w-1 rounded-full bg-current" :class="store.isSaving ? 'animate-pulse' : ''"></span>
                    {{ saveStatusText }}
                </span>

                <button
                    v-if="entity.is_media && !mediaStore.isOpen"
                    type="button"
                    class="ml-2 flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-lg shadow-blue-900/20 transition-all hover:bg-blue-500 active:scale-95"
                    title="فتح المشغل"
                    @click="mediaStore.setOpen(true)"
                >
                    <svg class="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                        <polygon points="6 3 20 12 6 21 6 3"></polygon>
                    </svg>
                </button>

                <button
                    type="button"
                    class="shrink-0 rounded bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg shadow-blue-900/20 transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
                    :disabled="isSaveDisabled"
                    :title="
                        isEphemeralDocument
                            ? 'لا يمكن حفظ عقدة مؤقتة'
                            : localFullView && !isDocumentLockHeld
                              ? 'قفل المستند غير نشط'
                              : 'حفظ'
                    "
                    @click="saveDocument()"
                >
                    {{ store.isSaving ? 'جارٍ الحفظ…' : 'حفظ' }}
                </button>
            </div>
        </header>

        <div class="relative flex-1 overflow-hidden">
            <SplitPane v-if="!entity.is_media" :initial-split="40" :min-size="20" persistence-key="studio-split-pane">
                <template #pane-1>
                    <EditorPane
                        v-model:save-mode="saveMode"
                        v-model:change-summary="changeSummary"
                        :entity="entity"
                        :content-node="content_node"
                        :default-node-type="node_types[0]?.value ?? null"
                        :event_recordings="event_recordings ?? []"
                        :autoplay="autoplay"
                        @select-recording="selectRecording"
                        @navigate="navigateToChild"
                        @navigate-full="navigateToFull"
                        @add-node="handleInsertNode"
                        @deleted="handleMediaDeleted"
                    />
                </template>
                <template #pane-2>
                    <FullViewSegments
                        v-if="localFullView && entity.entity_type !== 'manuscript'"
                        :active-child-id="active_child_id"
                        @navigate="navigateToChild"
                    />
                    <ReferencePane
                        v-else
                        :entity="entity"
                        :nodes="nodes"
                        :active-child-id="active_child_id"
                        :manuscript="manuscript ?? null"
                        :siblings="siblings ?? []"
                        @navigate="navigateToChild"
                    />
                </template>
            </SplitPane>

            <div v-else class="relative h-full w-full">
                <EditorPane
                    v-model:save-mode="saveMode"
                    v-model:change-summary="changeSummary"
                    :entity="entity"
                    :content-node="content_node"
                    :default-node-type="node_types[0]?.value ?? null"
                    :event_recordings="event_recordings ?? []"
                    :autoplay="autoplay"
                    @select-recording="selectRecording"
                    @navigate="navigateToChild"
                    @navigate-full="navigateToFull"
                    @add-node="handleInsertNode"
                    @deleted="handleMediaDeleted"
                />
            </div>
        </div>

        <VersionHistoryPanel
            v-if="isHistoryOpen && !isHistoryDisabled"
            :versions="historyVersions"
            :count="historyCount"
            :type="entity.entity_type"
            :slug="entity.slug"
            :node-id="lockNodeId"
            :disabled="isHistoryDisabled"
            :load-error="historyError"
            @close="closeHistory"
            @restored="handleVersionRestored"
        />
    </div>
</template>
