// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { router } from '@inertiajs/vue3';
import { defineComponent, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorStore } from '../../../composables/editorStore';
import { useMediaStore } from '../../../composables/mediaStore';
import type { StudioEntity } from '../../../composables/studioContracts';
import StudioLayout from '../StudioLayout.vue';

const h = vi.hoisted(() => ({
    acquireStudio: vi.fn(async () => {}),
    releaseStudio: vi.fn(async () => true),
    stopStudio: vi.fn(),
    acquireDocument: vi.fn(async () => {}),
    releaseDocument: vi.fn(async () => true),
    stopDocument: vi.fn(),
    loadHistory: vi.fn(async () => true),
    insertNode: vi.fn(async (): Promise<{ ok: boolean; message?: string }> => ({ ok: true })),
    save: vi.fn(async () => true),
    confirm: vi.fn(async () => true),
    reloadAfterDeletion: vi.fn(),
}));

vi.mock('../../../composables/studioLock', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../composables/studioLock')>();
    const { computed, ref } = await import('vue');

    return {
        ...actual,
        useStudioLock: () => ({
            nodeId: ref<string | null>(null),
            isLocked: computed(() => false),
            lockToken: ref<string | null>(null),
            acquire: h.acquireStudio,
            release: h.releaseStudio,
            stopHeartbeat: h.stopStudio,
            setConflict: vi.fn(),
            reset: vi.fn(),
        }),
    };
});

vi.mock('../../../composables/documentLock', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../composables/documentLock')>();
    const { computed, ref } = await import('vue');

    return {
        ...actual,
        useDocumentLock: () => ({
            entityId: ref<string | null>(null),
            entityType: ref<string | null>(null),
            isLocked: computed(() => false),
            lockToken: ref<string | null>(null),
            acquire: h.acquireDocument,
            release: h.releaseDocument,
            stopHeartbeat: h.stopDocument,
            reset: vi.fn(),
        }),
    };
});

vi.mock('../../../composables/useVersionSummaries', async () => {
    const { ref } = await import('vue');

    return {
        useVersionSummaries: () => ({
            versions: ref([]),
            count: ref(0),
            isLoading: ref(false),
            error: ref<string | null>(null),
            load: h.loadHistory,
        }),
    };
});

vi.mock('../../../composables/useStudioContentProcess', () => ({
    useStudioContentProcess: () => ({ insertNode: h.insertNode }),
}));

vi.mock('../../../composables/useEditorSave', () => ({
    useEditorSave: () => ({ save: h.save }),
}));

vi.mock('../../../composables/confirmDialog', () => ({
    confirmAction: h.confirm,
}));

vi.mock('../../../composables/studioMediaDeletion', () => ({
    reloadAfterMediaDeletion: h.reloadAfterDeletion,
}));

vi.mock('@inertiajs/vue3', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@inertiajs/vue3')>();

    return {
        ...actual,
        Head: { name: 'Head', template: '<div />' },
        router: { get: vi.fn(), reload: vi.fn(), visit: vi.fn() },
    };
});

const NODE_ID = '11111111-1111-4111-8111-111111111111';

const ENTITY: StudioEntity = {
    id: 'entity-1',
    entity_type: 'audio',
    title: 'Audio One',
    slug: 'audio-one',
    label: 'صوت',
    is_media: true,
    duration_ms: 120_000,
    stream_url: null,
    file_path: null,
};

const baseProps = (overrides: Record<string, unknown> = {}) => ({
    entity: ENTITY,
    nodes: [],
    content_node: {
        id: NODE_ID,
        slug: 'node-one',
        title: 'One',
        content: '<p>text</p>',
    },
    editor_content: '<p>text</p>',
    full_content: '<h2 class="structure-marker" data-id="' + NODE_ID + '">Full</h2>',
    is_full_view: false,
    active_child_id: NODE_ID,
    content_versions: [],
    content_versions_count: 0,
    node_types: [{ value: 'segment', label: 'مقطع' }],
    title: 'Audio One',
    ...overrides,
});

const SplitPaneStub = defineComponent({
    name: 'SplitPane',
    template: '<div data-test="split-pane"><slot name="pane-1" /><slot name="pane-2" /></div>',
});

const EditorPaneStub = defineComponent({
    name: 'EditorPane',
    emits: ['navigate', 'navigate-full', 'add-node', 'deleted', 'update:saveMode', 'update:changeSummary'],
    template: `
        <div data-test="editor-pane">
            <button data-test="editor-add" @click="$emit('add-node', { type: 'segment', title: 'New', time: 5 })">add</button>
            <button data-test="editor-deleted" @click="$emit('deleted')">deleted</button>
            <button data-test="editor-deleted-active" @click="$emit('deleted', { id: '${NODE_ID}', slug: 'node-one', title: 'One' })">deleted-active</button>
            <button data-test="editor-navigate-full" @click="$emit('navigate-full')">navigate-full</button>
        </div>
    `,
});

const ReferencePaneStub = defineComponent({
    name: 'ReferencePane',
    emits: ['navigate'],
    template: '<div data-test="reference-pane" />',
});

const StudioAddButtonStub = defineComponent({
    name: 'StudioAddButton',
    template: '<div data-test="studio-add-button" />',
});

const VersionHistoryPanelStub = defineComponent({
    name: 'VersionHistoryPanel',
    emits: ['close', 'restored'],
    template: `
        <div data-test="history-panel">
            <button data-test="history-restored" @click="$emit('restored')">restored</button>
            <button data-test="history-close" @click="$emit('close')">close</button>
        </div>
    `,
});

const stubs = {
    Head: true,
    SplitPane: SplitPaneStub,
    EditorPane: EditorPaneStub,
    ReferencePane: ReferencePaneStub,
    FullViewSegments: true,
    StudioAddButton: StudioAddButtonStub,
    VersionHistoryPanel: VersionHistoryPanelStub,
    StudioLockStatus: true,
    DocumentLockStatus: true,
};

const wrappers: Array<ReturnType<typeof mountLayout>> = [];

const mountLayout = (props: Record<string, unknown> = {}) =>
    mount(StudioLayout, {
        props: baseProps(props) as never,
        global: { stubs },
    });

beforeEach(() => {
    h.acquireStudio.mockClear();
    h.releaseStudio.mockClear();
    h.stopStudio.mockClear();
    h.acquireDocument.mockClear();
    h.releaseDocument.mockClear();
    h.stopDocument.mockClear();
    h.loadHistory.mockClear();
    h.insertNode.mockReset();
    h.insertNode.mockResolvedValue({ ok: true });
    h.save.mockClear();
    h.save.mockResolvedValue(true);
    h.confirm.mockReset();
    h.confirm.mockResolvedValue(true);
    h.reloadAfterDeletion.mockClear();

    vi.mocked(router.get).mockClear();
    vi.mocked(router.reload).mockClear();

    const store = useEditorStore();
    store.savedContentSnapshot = '';
    store.updateContent('');
    store.setEditor(null);

    useMediaStore().setOpen(false);

    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.restoreAllMocks();
});

describe('StudioLayout', () => {
    it('loads the active node and acquires the node lock on mount', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        const store = useEditorStore();

        expect(store.editorMode).toBe('audio');
        expect(useMediaStore().isOpen).toBe(true);
        expect(store.currentContentNode?.id).toBe(NODE_ID);
        expect(h.acquireStudio).toHaveBeenCalledWith(NODE_ID);
        expect(h.releaseDocument).toHaveBeenCalled();
    });

    it('acquires the document lock in full view and releases the node lock', async () => {
        const wrapper = mountLayout({ is_full_view: true, content_node: null });
        wrappers.push(wrapper);
        await flushPromises();

        expect(h.acquireDocument).toHaveBeenCalledWith('audio', 'entity-1');
        expect(h.releaseStudio).toHaveBeenCalled();
    });

    it('saves on Ctrl/Cmd+S', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
        await flushPromises();

        expect(h.save).toHaveBeenCalledWith({ mode: 'milestone', summary: undefined });
    });

    it('switches locks when leaving full view', async () => {
        const wrapper = mountLayout({ is_full_view: true, content_node: null });
        wrappers.push(wrapper);
        await flushPromises();

        h.acquireStudio.mockClear();
        h.releaseDocument.mockClear();

        await wrapper.setProps({
            is_full_view: false,
            content_node: baseProps().content_node,
        } as never);
        await flushPromises();

        expect(h.releaseDocument).toHaveBeenCalled();
        expect(h.acquireStudio).toHaveBeenCalledWith(NODE_ID);
    });

    it('loads history summaries and reloads after restore', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        await wrapper.find('button[aria-label="سجل النسخ"]').trigger('click');
        await flushPromises();

        expect(h.loadHistory).toHaveBeenCalled();
        expect(wrapper.find('[data-test="history-panel"]').exists()).toBe(true);

        await wrapper.find('[data-test="history-restored"]').trigger('click');

        expect(router.reload).toHaveBeenCalledWith({
            only: ['content_node', 'editor_content', 'full_content', 'content_versions', 'content_versions_count'],
        });
    });

    it('ignores server content sync while there are unsaved changes', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        const store = useEditorStore();
        store.updateContent('<p>dirty</p>');

        await wrapper.setProps({ editor_content: '<p>server</p>' } as never);
        await flushPromises();

        expect(store.content).toBe('<p>dirty</p>');
        expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Ignoring server content sync'));
    });

    it('flushes dirty content before navigation and blocks on a refused confirmation', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        const store = useEditorStore();
        const save = vi.spyOn(store, 'save').mockResolvedValue(false);

        store.updateContent('<p>dirty</p>');
        h.confirm.mockResolvedValueOnce(false);

        await wrapper.find('a[title="عرض كافة المحتوى مدمجاً"]').trigger('click');
        await flushPromises();

        expect(save).toHaveBeenCalledWith({ mode: 'autosave', silent: true });
        expect(h.confirm).toHaveBeenCalled();
        expect(router.get).not.toHaveBeenCalled();
    });

    it('inserts nodes and surfaces insertion failures', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        await wrapper.find('[data-test="editor-add"]').trigger('click');
        await flushPromises();

        expect(h.insertNode).toHaveBeenCalledWith('segment', 'New', 5);

        h.insertNode.mockResolvedValueOnce({ ok: false, message: 'تعذر الإضافة' });

        await wrapper.find('[data-test="editor-add"]').trigger('click');
        await flushPromises();

        expect(wrapper.find('[role="alert"]').text()).toContain('تعذر الإضافة');
    });

    it('reloads after media deletion', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        await wrapper.find('[data-test="editor-deleted"]').trigger('click');

        expect(h.reloadAfterDeletion).toHaveBeenCalledWith(router);
    });

    it('renders the manuscript split layout with the reference pane', async () => {
        const wrapper = mountLayout({
            entity: { ...ENTITY, entity_type: 'manuscript', is_media: false, label: 'مخطوطة' },
        });
        wrappers.push(wrapper);
        await flushPromises();
        await nextTick();

        expect(wrapper.find('[data-test="split-pane"]').exists()).toBe(true);
        expect(wrapper.find('[data-test="reference-pane"]').exists()).toBe(true);
    });

    it('loads media segments and playback metadata into the shared player store', async () => {
        const secondId = '22222222-2222-4222-8222-222222222222';
        const nodes = [
            {
                id: NODE_ID,
                parent_id: null,
                title: 'المقطع الأول',
                slug: 'segment-one',
                node_type: 'segment',
                node_type_label: 'مقطع',
                order: 1,
                depth: 0,
                is_leaf: true,
                start_ms: 5_000,
                end_ms: 10_000,
                content_hash: null,
            },
            {
                id: secondId,
                parent_id: null,
                title: 'المقطع الثاني',
                slug: 'segment-two',
                node_type: 'segment',
                node_type_label: 'مقطع',
                order: 2,
                depth: 0,
                is_leaf: true,
                start_ms: 15_000,
                end_ms: 20_000,
                content_hash: null,
            },
        ];

        const wrapper = mountLayout({
            nodes,
            entity: { ...ENTITY, file_path: 'audio/lesson.mp3' },
        });
        wrappers.push(wrapper);
        await flushPromises();

        const media = useMediaStore();
        expect(media.type).toBe('audio');
        expect(media.segments).toEqual([
            { id: NODE_ID, slug: 'segment-one', title: 'المقطع الأول', label: 'المقطع الأول', start: 5, end: 10 },
            { id: secondId, slug: 'segment-two', title: 'المقطع الثاني', label: 'المقطع الثاني', start: 15, end: 20 },
        ]);
        expect(media.currentMedia).toMatchObject({
            id: 'entity-1',
            title: 'Audio One',
            slug: 'audio-one',
            entity_type: 'audio',
            duration: 120,
            stream_url: undefined,
        });
    });

    it('reopens the player from the toolbar after closing it', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        const media = useMediaStore();
        expect(media.isOpen).toBe(true);
        expect(wrapper.find('button[title="فتح المشغل"]').exists()).toBe(false);

        media.setOpen(false);
        await nextTick();

        const reopen = wrapper.find('button[title="فتح المشغل"]');
        expect(reopen.exists()).toBe(true);
        await reopen.trigger('click');
        expect(media.isOpen).toBe(true);
        expect(wrapper.find('button[title="فتح المشغل"]').exists()).toBe(false);
    });

    it('routes to a remaining sibling when the deleted segment is the active node', async () => {
        const secondId = '22222222-2222-4222-8222-222222222222';
        const nodes = [
            {
                id: NODE_ID,
                parent_id: null,
                title: 'One',
                slug: 'node-one',
                node_type: 'segment',
                node_type_label: 'مقطع',
                order: 1,
                depth: 0,
                is_leaf: true,
                start_ms: 0,
                end_ms: 1_000,
                content_hash: null,
            },
            {
                id: secondId,
                parent_id: null,
                title: 'Two',
                slug: 'node-two',
                node_type: 'segment',
                node_type_label: 'مقطع',
                order: 2,
                depth: 0,
                is_leaf: true,
                start_ms: 1_000,
                end_ms: 2_000,
                content_hash: null,
            },
        ];

        const wrapper = mountLayout({ nodes });
        wrappers.push(wrapper);
        await flushPromises();

        await wrapper.find('[data-test="editor-deleted-active"]').trigger('click');

        expect(h.reloadAfterDeletion).not.toHaveBeenCalled();
        expect(router.get).toHaveBeenCalledWith(
            `/studio/audio/audio-one/${secondId}`,
            {},
            { preserveState: true, preserveScroll: true },
        );
    });
});
