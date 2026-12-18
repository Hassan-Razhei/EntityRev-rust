// ─── Editor autosave ──────────────────────────────────────────────────────
// 30-second autosave loop for the editor store, plus a best-effort flush when
// the component that owns it unmounts.

import { getCurrentInstance, getCurrentScope, onMounted, onScopeDispose } from 'vue';

import { useEditorStore, type EditorSaveOptions } from './editorStore';
import { isStudioLockableNodeId } from './studioLock';

export interface UseEditorSaveOptions {
    autoStart?: boolean;
}

export function useEditorSave({ autoStart = false }: UseEditorSaveOptions = {}) {
    const store = useEditorStore();
    let autoSaveInterval: ReturnType<typeof setInterval> | null = null;

    const save = async (options: EditorSaveOptions = {}): Promise<boolean> => {
        return await store.save(options);
    };

    const startAutoSave = () => {
        if (autoSaveInterval) clearInterval(autoSaveInterval);
        autoSaveInterval = setInterval(() => {
            const nodeId = store.currentContentNode?.id;
            const isEphemeralNode =
                store.currentContentNode?.isEphemeral === true ||
                (nodeId !== 'full' && !isStudioLockableNodeId(nodeId));

            if (
                store.hasUnsavedChanges &&
                !store.isSaving &&
                store.currentContentNode &&
                store.currentEntity &&
                !isEphemeralNode
            ) {
                void save({ mode: 'autosave', silent: true });
            }
        }, 30_000);
    };

    const stopAutoSave = () => {
        if (autoSaveInterval) {
            clearInterval(autoSaveInterval);
            autoSaveInterval = null;
        }
    };

    const flush = async (): Promise<boolean> => {
        if (!store.hasUnsavedChanges || store.isSaving) {
            return false;
        }

        return await save({ mode: 'autosave', silent: true });
    };

    if (autoStart && getCurrentInstance()) {
        onMounted(() => {
            startAutoSave();
        });
    }

    if (getCurrentScope()) {
        onScopeDispose(() => {
            // Best-effort flush before the editor is destroyed. The store's mutex
            // makes this a no-op when another save is already in flight.
            void flush();
            stopAutoSave();
        });
    }

    return {
        save,
        flush,
        startAutoSave,
        stopAutoSave,
    };
}
