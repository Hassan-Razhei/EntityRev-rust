// ─── Studio content process ───────────────────────────────────────────────
// The orchestrator behind the add-node button: validates the node kind,
// resolves its parent, persists it and refreshes the studio page props.

import { router } from '@inertiajs/vue3';

import { useEditorStore } from './editorStore';
import { useMediaStore, type MediaSegment } from './mediaStore';
import { failureMessage, requestJson } from './studioApi';
import { allowedVisualMap, isAllowedContentNodeType, type ContentNode } from './studioContracts';
import { isStudioLockableNodeId } from './studioLock';

/** Page props refreshed after a node is inserted. */
export const STUDIO_NODE_INSERTED_PROPS = [
    'entity',
    'nodes',
    'content_node',
    'editor_content',
    'full_content',
    'active_child_id',
    'content_versions',
    'content_versions_count',
] as const;

export interface InsertNodeResult {
    ok: boolean;
    message?: string;
    node?: ContentNode;
}

interface InsertNodeResponse {
    message?: string;
    node?: ContentNode;
    redirect?: string;
}

export function useStudioContentProcess() {
    const editorStore = useEditorStore();
    const mediaStore = useMediaStore();

    const insertNode = async (
        type: string,
        title: string,
        time: number | null = null,
        parentId: string | null = null,
    ): Promise<InsertNodeResult> => {
        const entity = editorStore.currentEntity;

        if (!entity) {
            return { ok: false, message: 'تعذر تحديد الكيان.' };
        }

        const visualMap = allowedVisualMap(editorStore.resourceData?.visual_map);

        if (!isAllowedContentNodeType(type) || !visualMap[type]) {
            return { ok: false, message: 'نوع العنصر غير مدعوم.' };
        }

        const entityType = editorStore.editorMode;
        const isMedia = entityType === 'audio' || entityType === 'video';
        const activeNodeId = parentId ?? editorStore.currentContentNode?.id ?? null;
        const resolvedParentId = !isMedia && isStudioLockableNodeId(activeNodeId) ? activeNodeId : null;

        let optimisticSegment: MediaSegment | null = null;

        if (isMedia && time !== null) {
            if (typeof time !== 'number' || !Number.isFinite(time) || time < 0) {
                return { ok: false, message: 'وقت العنصر غير صالح: يجب أن يكون رقماً غير سالب.' };
            }

            optimisticSegment = mediaStore.addSegment({ title, start: time }, { setActive: false });
        }

        try {
            const response = await requestJson<InsertNodeResponse>(
                `/studio/${encodeURIComponent(entityType)}/${encodeURIComponent(entity.slug)}/nodes`,
                {
                    method: 'POST',
                    body: {
                        type,
                        title,
                        time,
                        parent_id: resolvedParentId ?? undefined,
                    },
                },
            );

            if (optimisticSegment?.slug) {
                mediaStore.removeSegment(optimisticSegment.slug);
            }

            router.reload({ only: [...STUDIO_NODE_INSERTED_PROPS] });

            editorStore.lastSaveMessage = null;
            editorStore.lastSaveIsError = false;

            return { ok: true, node: response?.node };
        } catch (error) {
            if (optimisticSegment?.slug) {
                mediaStore.removeSegment(optimisticSegment.slug);
            }

            const message = `فشل إضافة العقدة: ${failureMessage(error)}`;
            editorStore.lastSaveMessage = message;
            editorStore.lastSaveIsError = true;

            return { ok: false, message };
        }
    };

    return { editorStore, mediaStore, insertNode };
}
