// ─── Editor store ─────────────────────────────────────────────────────────
// Pinia-free port of the reference EditorStore: document loading, dirty
// tracking, the save contract and the lock handshake, plus the editor
// presence and command surface from the reference TiptapStore.

import type { Editor } from '@tiptap/vue-3';
import type { JSONContent } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { computed, ref, shallowRef } from 'vue';

import { splitFullViewSegments } from '../components/editor/fullView/splitFullView';
import { splitFootnoteBodies } from '../components/editor/footnotes/footnoteJson';
import { runEditorCommand, type EditorCommandName, type EditorCommandValue } from '../components/editor/editorCommands';
import { createStore } from './store';
import { StudioApiError } from './studioApi';
import { requestJson } from './studioApi';
import { isStudioLockableNodeId, useStudioLock } from './studioLock';
import type { ContentNode, NodeSummary } from './studioContracts';

export type SaveMode = 'autosave' | 'milestone';

/** A child row of the entity as the studio UI caches it. */
export interface EditorEntityChild {
    id?: string;
    _id?: string;
    slug?: string;
    title?: string;
    content?: string;
    content_html?: string;
    html_content?: string;
}

/** The entity being edited. */
export interface EditorEntity {
    id: string;
    slug: string;
    title?: string;
    children?: EditorEntityChild[];
}

/** Previous/next pointers the backend sends with the document. */
export interface EditorNavigation {
    prev?: NodeSummary | null;
    next?: NodeSummary | null;
    [key: string]: unknown;
}

/** The resource payload used by the studio sidebar. */
export interface StudioResourceData {
    visual_map?: Record<string, unknown>;
    [key: string]: unknown;
}

/** A revision row as returned by a save or the versions panel. */
export interface EditorRevision {
    id?: string;
    node_type?: string;
    node_id?: string;
    version_number: number;
    content_hash?: string;
    title?: string;
    content_html?: string | null;
    content_json?: unknown;
    plain_text?: string | null;
    word_count?: number;
    char_count?: number;
    change_summary?: string | null;
    created_by?: string | null;
    created_at?: string;
}

/** The JSON body of a save response. */
export interface SaveNodeResponse {
    message?: string;
    last_saved?: string;
    revision?: EditorRevision;
    revisions?: EditorRevision[];
    full_content?: string;
    updated_count?: number;
}

export interface EditorSaveOptions {
    mode?: SaveMode;
    silent?: boolean;
    summary?: string;
}

/** One read of the live editor, reused by the save payload and exporters. */
export interface EditorSnapshot {
    html: string;
    text: string;
    json: JSONContent | null;
    doc: ProseMirrorNode | null;
    hasEditor: boolean;
}

interface StudioSaveContent {
    html: string;
    json?: JSONContent;
    text?: string;
}

/** One child slice of a full-view save. */
interface StudioSaveSegment {
    id: string;
    title?: string;
    json: JSONContent[];
    footnotes?: Record<string, unknown>;
}

interface StudioSavePayload {
    content: StudioSaveContent;
    title: string;
    summary?: string;
    save_mode: SaveMode;
    lock_token?: string;
    document_lock_token?: string;
    lock_node_id?: string;
    base_content_hashes?: Record<string, string>;
    footnotes?: Record<string, unknown>;
    json_content?: JSONContent;
    plain_text?: string;
    segments?: StudioSaveSegment[];
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ErrorResponse {
    status?: number;
    data?: unknown;
}

function errorStatus(error: unknown): number | null {
    if (error instanceof StudioApiError) {
        return error.status;
    }

    const response = (error as { response?: ErrorResponse } | null)?.response;

    return typeof response?.status === 'number' ? response.status : null;
}

function errorPayload(error: unknown): unknown {
    if (error instanceof StudioApiError) {
        return error.payload;
    }

    return (error as { response?: ErrorResponse } | null)?.response?.data;
}

function payloadMessage(payload: unknown): string | null {
    if (payload && typeof payload === 'object') {
        const message = (payload as { message?: unknown }).message;

        if (typeof message === 'string' && message) {
            return message;
        }
    }

    return null;
}

function createEditorStore() {
    const lockState = useStudioLock();

    // State
    const currentEntity = ref<EditorEntity | null>(null);
    const currentContentNode = ref<ContentNode | null>(null);
    const content = ref('');
    const isToolbarPinned = ref(false);
    const editorMode = ref('book');
    const isSaving = ref(false);
    const lastSaved = ref<Date | null>(null);
    const lastRevision = ref<EditorRevision | null>(null);
    const lastRevisions = ref<EditorRevision[]>([]);
    const lastSaveMessage = ref<string | null>(null);
    const lastSaveIsError = ref(false);
    const documentLockToken = ref<string | null>(null);
    const resourceData = ref<StudioResourceData | null>(null);
    const hierarchy = ref<NodeSummary[]>([]);
    const navigation = ref<EditorNavigation>({ prev: null, next: null });
    const contentVersion = ref(0);
    const savedContentSnapshot = ref('');
    const savedTitleSnapshot = ref('');
    const fullContent = ref('');
    const baseContentHashes = ref<Record<string, string>>({});
    const saveGeneration = ref(0);
    const inFlightSave = ref<Promise<boolean> | null>(null);
    let inFlightSaveMeta: {
        request: Promise<boolean>;
        generation: number;
        node: ContentNode | null;
    } | null = null;

    // Editor presence. shallowRef keeps Vue from proxying the Tiptap instance.
    const editor = shallowRef<Editor | null>(null);
    const revision = ref(0);
    let revisionHandler: (() => void) | null = null;

    // Getters
    const documentTitle = computed(() => currentContentNode.value?.title || 'مستند جديد');

    const hasUnsavedChanges = computed(() => {
        if (content.value !== savedContentSnapshot.value) {
            return true;
        }

        const node = currentContentNode.value;

        return Boolean(node && node.id !== 'full' && (node.title ?? '') !== savedTitleSnapshot.value);
    });

    const canUndo = computed(() => {
        void revision.value;

        return Boolean(editor.value?.can().undo());
    });

    const canRedo = computed(() => {
        void revision.value;

        return Boolean(editor.value?.can().redo());
    });

    // Actions
    const setBaseContentHashes = (html: string | null | undefined) => {
        const hashes: Record<string, string> = {};

        if (typeof html === 'string' && html !== '') {
            const markers = html.match(/<h[1-6][^>]*class="[^"]*structure-marker[^"]*"[^>]*>/gi) || [];

            for (const marker of markers) {
                const id = marker.match(/data-id="([^"]+)"/)?.[1];
                const hash = marker.match(/data-content-hash="([^"]*)"/)?.[1];

                if (id && hash) {
                    hashes[id] = hash;
                }
            }
        }

        baseContentHashes.value = hashes;
    };

    const loadDocument = (
        entity: EditorEntity | null,
        contentNode: ContentNode | null,
        hierarchyData: NodeSummary[] = [],
        navigationData: EditorNavigation = {},
    ) => {
        saveGeneration.value++;
        inFlightSave.value = null;
        inFlightSaveMeta = null;
        isSaving.value = false;
        currentEntity.value = entity;
        const nodeContent =
            contentNode?.content !== undefined
                ? contentNode.content
                : (contentNode?.content_html ?? contentNode?.html_content ?? '');
        currentContentNode.value = contentNode
            ? {
                  ...contentNode,
                  content: nodeContent,
              }
            : null;
        content.value = nodeContent;
        savedContentSnapshot.value = nodeContent;
        savedTitleSnapshot.value = contentNode?.id === 'full' ? '' : (contentNode?.title ?? '');
        if (contentNode?.id === 'full') {
            fullContent.value = nodeContent;
            setBaseContentHashes(nodeContent);
        }
        hierarchy.value = hierarchyData;
        navigation.value = navigationData;
        contentVersion.value = 0;
        lastSaveIsError.value = false;
        lastSaveMessage.value = null;
        lastRevision.value = null;
        lastRevisions.value = [];
    };

    const updateContent = (newContent: string) => {
        content.value = newContent;
        contentVersion.value++;
    };

    const togglePin = () => {
        isToolbarPinned.value = !isToolbarPinned.value;
    };

    const setEditorMode = (mode: string) => {
        editorMode.value = mode;
        resourceData.value = null;
    };

    const setResourceData = (data: StudioResourceData | null) => {
        resourceData.value = data;
    };

    const setTitle = (title: string) => {
        if (currentContentNode.value) {
            currentContentNode.value.title = title;
        }
    };

    const setDocumentLockToken = (token: string | null | undefined) => {
        documentLockToken.value = token || null;
    };

    const setEditor = (instance: Editor | null) => {
        if (editor.value && revisionHandler) {
            editor.value.off('transaction', revisionHandler);
            editor.value.off('selectionUpdate', revisionHandler);
        }

        editor.value = instance;
        revisionHandler = instance
            ? () => {
                  revision.value += 1;
              }
            : null;

        if (instance && revisionHandler) {
            instance.on('transaction', revisionHandler);
            instance.on('selectionUpdate', revisionHandler);
        }
    };

    const executeCommand = (command: EditorCommandName, value: EditorCommandValue = null): boolean =>
        runEditorCommand(editor.value, command, value);

    const isActive = (name: string, attributes: Record<string, unknown> = {}): boolean => {
        // Read the revision so toolbar active states re-render on transactions.
        void revision.value;

        if (!editor.value) {
            return false;
        }

        return editor.value.isActive(name, attributes);
    };

    /** Read the live editor once; exporters and the save payload reuse it. */
    const snapshotEditor = (): EditorSnapshot => {
        const instance = editor.value;

        if (!instance) {
            return { html: content.value, text: '', json: null, doc: null, hasEditor: false };
        }

        return {
            html: instance.getHTML(),
            text: instance.getText(),
            json: instance.getJSON(),
            doc: instance.state.doc,
            hasEditor: true,
        };
    };

    const performSave = async (options: EditorSaveOptions = {}): Promise<boolean> => {
        const node = currentContentNode.value;
        const entity = currentEntity.value;

        if (!node || !entity) {
            return false;
        }

        const generation = saveGeneration.value;
        const nodeSnapshot = node;
        const childId = node.id === 'full' ? 'full' : node._id || node.id;
        const title = node.title ?? '';
        const saveMode: SaveMode = options.mode === 'milestone' ? 'milestone' : 'autosave';
        const lockToken = lockState.lockToken.value;
        const lockNodeId = lockState.nodeId.value;

        // Ephemeral nodes (local media segments, slugs, temp ids) have no
        // persisted row and must never be sent to the save endpoint.
        const isEphemeralNode = node.isEphemeral === true || (childId !== 'full' && !isStudioLockableNodeId(childId));

        if (isEphemeralNode) {
            if (!options.silent) {
                lastSaveMessage.value = 'لا يمكن حفظ عقدة مؤقتة — افتح العقدة المحفوظة أولاً.';
            }

            lastSaveIsError.value = true;

            return false;
        }

        if (childId !== 'full' && (!lockToken || lockNodeId !== childId)) {
            if (!options.silent) {
                lastSaveMessage.value = 'لا يمكن الحفظ: لا يوجد قفل نشط لهذه العقدة.';
            }

            lastSaveIsError.value = true;

            return false;
        }

        if (childId === 'full' && !documentLockToken.value) {
            if (!options.silent) {
                lastSaveMessage.value = 'لا يمكن الحفظ: قفل المستند غير نشط — أعد المحاولة.';
            }

            lastSaveIsError.value = true;

            return false;
        }

        isSaving.value = true;

        try {
            const snapshot = snapshotEditor();
            const html = snapshot.hasEditor ? snapshot.html : content.value;

            if (html !== content.value) {
                content.value = html;
            }

            const { json: strippedJson, footnotes } = splitFootnoteBodies(snapshot.json);

            const payload: StudioSavePayload = {
                content: {
                    html,
                    ...(strippedJson ? { json: strippedJson } : {}),
                    ...(snapshot.text ? { text: snapshot.text } : {}),
                },
                title,
                save_mode: saveMode,
            };

            if (Object.keys(footnotes).length > 0) {
                payload.footnotes = footnotes;
            }

            if (options.summary) {
                payload.summary = options.summary;
            }

            if (childId === 'full') {
                payload.base_content_hashes = { ...baseContentHashes.value };
                payload.document_lock_token = documentLockToken.value ?? undefined;

                if (strippedJson) {
                    payload.json_content = strippedJson;
                }

                if (snapshot.text) {
                    payload.plain_text = snapshot.text;
                }

                payload.segments = splitFullViewSegments(snapshot.doc)
                    .filter((segment) => UUID_PATTERN.test(segment.id))
                    .map((segment) => {
                        const segmentDoc: JSONContent = {
                            type: 'doc',
                            content: segment.nodes.map((child) => child.toJSON() as JSONContent),
                        };
                        const split = splitFootnoteBodies(segmentDoc);

                        return {
                            id: segment.id,
                            ...(segment.title ? { title: segment.title } : {}),
                            json: split.json?.content ?? [],
                            ...(Object.keys(split.footnotes).length > 0 ? { footnotes: split.footnotes } : {}),
                        };
                    });

                if (lockToken && lockNodeId) {
                    payload.lock_token = lockToken;
                    payload.lock_node_id = lockNodeId;
                }
            } else if (lockToken && lockNodeId === childId) {
                payload.lock_token = lockToken;
            }

            const base = `/studio/${encodeURIComponent(editorMode.value)}/${encodeURIComponent(entity.slug)}`;
            const url = childId === 'full' ? `${base}/save` : `${base}/${encodeURIComponent(childId)}/save`;

            const data = await requestJson<SaveNodeResponse>(url, {
                method: 'POST',
                body: payload,
            });

            const revision = data.revision ?? data.revisions?.[0] ?? null;
            const revisions = data.revisions ?? (revision ? [revision] : []);

            // A node switch or reload happened while this request was in flight.
            // Never apply the old response to the newly loaded document.
            if (generation !== saveGeneration.value || currentContentNode.value !== nodeSnapshot) {
                lastSaveMessage.value = 'تم تجاهل استجابة حفظ قديمة بعد تغيير العقدة.';

                return false;
            }

            lastSaveIsError.value = false;

            if (data.full_content !== undefined) {
                fullContent.value = data.full_content;
                setBaseContentHashes(data.full_content);
            }

            lastRevision.value = revision;
            lastRevisions.value = revisions;
            lastSaved.value = data.last_saved ? new Date(data.last_saved) : new Date();

            if (revisions.length > 1) {
                lastSaveMessage.value = `تم الحفظ — ${revisions.length} مراجعات`;
            } else if (revision) {
                lastSaveMessage.value = `تم الحفظ — مراجعة #${revision.version_number}`;
            } else {
                lastSaveMessage.value = 'تم الحفظ بنجاح';
            }

            // Sync local node state so hasUnsavedChanges immediately becomes false
            const loaded = currentContentNode.value;

            if (loaded) {
                loaded.content = content.value;
                loaded.content_html = content.value;
                loaded.html_content = content.value;
            }

            savedContentSnapshot.value = html;
            savedTitleSnapshot.value = title;

            // Also update node in currentEntity.children
            if (entity.children && childId !== 'full') {
                const targetChild = entity.children.find(
                    (child) => child.id === childId || child._id === childId || child.slug === childId,
                );

                if (targetChild) {
                    targetChild.title = loaded?.title ?? title;
                    targetChild.content = content.value;
                    targetChild.content_html = content.value;
                    targetChild.html_content = content.value;
                }
            }

            return true;
        } catch (error) {
            if (generation !== saveGeneration.value || currentContentNode.value !== nodeSnapshot) {
                return false;
            }

            if (errorStatus(error) === 423) {
                lockState.setConflict(errorPayload(error));

                if (!options.silent) {
                    lastSaveMessage.value = 'تعذر الحفظ: القفل محجوز لمستخدم آخر';
                }

                lastSaveIsError.value = true;

                return false;
            }

            const message = payloadMessage(errorPayload(error)) ?? (error instanceof Error ? error.message : '');

            lastSaveMessage.value = 'فشل الحفظ: ' + (message || 'تعذر إكمال الطلب.');
            lastSaveIsError.value = true;

            return false;
        } finally {
            if (generation === saveGeneration.value) {
                isSaving.value = false;
            }
        }
    };

    const save = (options: EditorSaveOptions = {}): Promise<boolean> => {
        const node = currentContentNode.value;
        const generation = saveGeneration.value;
        const existing = inFlightSave.value;

        if (
            existing &&
            inFlightSaveMeta &&
            inFlightSaveMeta.request === existing &&
            inFlightSaveMeta.generation === generation &&
            inFlightSaveMeta.node === node
        ) {
            return existing;
        }

        const request = performSave(options);
        inFlightSave.value = request;
        inFlightSaveMeta = { request, generation, node };

        void request.finally(() => {
            if (inFlightSave.value === request) {
                inFlightSave.value = null;
            }

            if (inFlightSaveMeta?.request === request) {
                inFlightSaveMeta = null;
            }
        });

        return request;
    };

    return createStore({
        // State
        currentEntity,
        currentContentNode,
        content,
        isToolbarPinned,
        editorMode,
        isSaving,
        lastSaved,
        lastRevision,
        lastRevisions,
        lastSaveMessage,
        lastSaveIsError,
        documentLockToken,
        resourceData,
        hierarchy,
        navigation,
        contentVersion,
        savedContentSnapshot,
        savedTitleSnapshot,
        fullContent,
        baseContentHashes,
        saveGeneration,
        inFlightSave,
        editor,
        revision,

        // Getters
        documentTitle,
        hasUnsavedChanges,
        canUndo,
        canRedo,

        // Actions
        setDocumentLockToken,
        loadDocument,
        setBaseContentHashes,
        updateContent,
        togglePin,
        setEditorMode,
        setResourceData,
        setTitle,
        setEditor,
        executeCommand,
        isActive,
        snapshotEditor,
        save,
    });
}

export type EditorStore = ReturnType<typeof createEditorStore>;

let editorStore: EditorStore | null = null;

/** The single editor store shared by the studio screens. */
export function useEditorStore(): EditorStore {
    if (!editorStore) {
        editorStore = createEditorStore();
    }

    return editorStore;
}
