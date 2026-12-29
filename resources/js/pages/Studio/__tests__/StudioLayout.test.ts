// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { router } from '@inertiajs/vue3';
import { defineComponent, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorStore } from '../../../composables/editorStore';
import { useMediaStore } from '../../../composables/mediaStore';
import { consumeMediaAutoplay, scheduleMediaAutoplay } from '../../../composables/mediaAutoplay';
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
    documentLocked: null as unknown as { value: boolean },
    documentToken: null as unknown as { value: string | null },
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
    const isLocked = ref(false);
    const token = ref<string | null>(null);

    h.documentLocked = isLocked;
    h.documentToken = token;

    return {
        ...actual,
        useDocumentLock: () => ({
            entityId: ref<string | null>(null),
            entityType: ref<string | null>(null),
            isLocked: computed(() => isLocked.value),
            lockToken: token,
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
const OTHER_NODE = '22222222-2222-4222-8222-222222222222';

const ENTITY: StudioEntity = {
    id: 'entity-1',
    entity_type: 'audio',
    title: 'Audio One',
    subtitle: null,
    original_title: null,
    copy_symbol: null,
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
    visual_map: { segment: { tag: 'h4', behavior: 'marker', label: 'مقطع' } },
    title: 'Audio One',
    ...overrides,
});

const SplitPaneStub = defineComponent({
    name: 'SplitPane',
    template: '<div data-test="split-pane"><slot name="pane-1" /><slot name="pane-2" /></div>',
});

const EditorPaneStub = defineComponent({
    name: 'EditorPane',
    props: ['event_recordings', 'autoplay'],
    emits: [
        'navigate',
        'navigate-full',
        'add-node',
        'deleted',
        'select-recording',
        'update:saveMode',
        'update:changeSummary',
    ],
    template: `
        <div data-test="editor-pane">
            <button data-test="editor-add" @click="$emit('add-node', { type: 'segment', title: 'New', time: 5 })">add</button>
            <button data-test="editor-deleted" @click="$emit('deleted')">deleted</button>
            <button data-test="editor-deleted-active" @click="$emit('deleted', { id: '${NODE_ID}', slug: 'node-one', title: 'One' })">deleted-active</button>
            <button data-test="editor-navigate" @click="$emit('navigate', '${OTHER_NODE}')">navigate</button>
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
    h.documentLocked.value = false;
    h.documentToken.value = null;

    vi.mocked(router.get).mockClear();
    vi.mocked(router.reload).mockClear();
    vi.mocked(router.visit).mockClear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/studio/audio/audio-one');

    const store = useEditorStore();
    store.loadDocument(null, null, [], {});
    store.setEditor(null);
    store.setDocumentLockToken(null);
    store.setResourceData(null);
    store.lastSaved = null;

    useMediaStore().setOpen(false);

    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    vi.restoreAllMocks();
    sessionStorage.clear();
});

describe('StudioLayout', () => {
    it('forwards event recordings to the editor pane', async () => {
        const eventRecordings = [
            {
                id: 'entity-1',
                slug: 'audio-one',
                title: 'Audio One',
                subtitle: null,
                copy_symbol: '001',
                stream_url: null,
                file_path: 'audio/one.mp3',
                cover_path: null,
                duration_ms: 120_000,
                format: 'mp3',
                channels: 'Mono',
                sample_rate: 44_100,
            },
        ];
        const wrapper = mountLayout({ event_recordings: eventRecordings });
        wrappers.push(wrapper);
        await flushPromises();

        expect(wrapper.findComponent(EditorPaneStub).props('event_recordings')).toEqual(eventRecordings);
    });

    it('navigates to the selected event recording and schedules autoplay', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        wrapper.findComponent(EditorPaneStub).vm.$emit('select-recording', { id: 'entity-2', slug: 'audio-two' });
        await flushPromises();

        expect(router.get).toHaveBeenCalledWith('/studio/audio/audio-two');
        expect(sessionStorage.getItem('media:autoplay-recording')).toBe('entity-2');
    });

    it('passes autoplay to the editor pane when its recording is scheduled', async () => {
        scheduleMediaAutoplay('entity-1');
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        expect(wrapper.findComponent(EditorPaneStub).props('autoplay')).toBe(true);
        expect(consumeMediaAutoplay('entity-1')).toBe(false);
    });

    it('shows the media subtitle in the header and falls back to the title when absent', async () => {
        const withSubtitle = mountLayout({
            entity: { ...ENTITY, subtitle: '  Audio subtitle  ' },
        });
        wrappers.push(withSubtitle);
        await flushPromises();
        expect(withSubtitle.find('h1').text()).toBe('Audio subtitle');

        const blank = mountLayout({ entity: { ...ENTITY, subtitle: '   ' } });
        wrappers.push(blank);
        await flushPromises();
        expect(blank.find('h1').text()).toBe('Audio One');
    });

    it('shows the original title in the header and falls back to the title when absent', async () => {
        const withOriginal = mountLayout({
            entity: { ...ENTITY, original_title: 'مفتاح الفايض في علم الفرايض' },
        });
        wrappers.push(withOriginal);
        await flushPromises();
        expect(withOriginal.find('h1').text()).toBe('مفتاح الفايض في علم الفرايض');
        expect(withOriginal.find('header').text()).not.toContain('audio-one');

        const fallback = mountLayout({ entity: { ...ENTITY, original_title: null } });
        wrappers.push(fallback);
        await flushPromises();
        expect(fallback.find('h1').text()).toBe('Audio One');

        const blank = mountLayout({ entity: { ...ENTITY, original_title: '   ' } });
        wrappers.push(blank);
        await flushPromises();
        expect(blank.find('h1').text()).toBe('Audio One');
    });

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

    it('keeps the manuscript viewer in the reference pane during full view', async () => {
        const wrapper = mountLayout({
            entity: { ...ENTITY, entity_type: 'manuscript', is_media: false, label: 'مخطوطة' },
            is_full_view: true,
            content_node: null,
            active_child_id: null,
        });
        wrappers.push(wrapper);
        await flushPromises();
        await nextTick();

        expect(wrapper.find('[data-test="reference-pane"]').exists()).toBe(true);
        expect(wrapper.find('full-view-segments-stub').exists()).toBe(false);
    });

    it('keeps full-view segments for non-manuscript entities', async () => {
        const wrapper = mountLayout({
            entity: { ...ENTITY, entity_type: 'book', is_media: false, label: 'كتاب' },
            is_full_view: true,
            content_node: null,
            active_child_id: null,
        });
        wrappers.push(wrapper);
        await flushPromises();
        await nextTick();

        expect(wrapper.find('[data-test="reference-pane"]').exists()).toBe(false);
        expect(wrapper.find('full-view-segments-stub').exists()).toBe(true);
    });

    it('returns to the cockpit from the header back button when the studio was opened from it', async () => {
        window.history.replaceState(
            null,
            '',
            '/studio/audio/audio-one?return_to=%2Fsuperadmin%2Fdashboard%3Fpage%3D2%23studio-audios',
        );
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        const back = wrapper.find('[data-test="studio-back"]');
        expect(back.exists()).toBe(true);

        await back.trigger('click');
        await flushPromises();

        expect(router.visit).toHaveBeenCalledWith('/superadmin/dashboard?page=2#studio-audios', { replace: true });
    });

    it('falls back to the entity page from the header back button without a cockpit return target', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        await wrapper.find('[data-test="studio-back"]').trigger('click');
        await flushPromises();

        expect(router.get).toHaveBeenCalledWith('/audios/entity-1');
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

    it('disables the full-view save button until the document lock is held', async () => {
        const wrapper = mountLayout({ is_full_view: true, content_node: null });
        wrappers.push(wrapper);
        await flushPromises();

        const saveButton = () => wrapper.findAll('button').find((button) => button.text().trim() === 'حفظ')!;

        expect(h.acquireDocument).toHaveBeenCalledWith('audio', 'entity-1');
        expect(saveButton().attributes('disabled')).toBeDefined();
        expect(saveButton().attributes('title')).toBe('قفل المستند غير نشط');

        h.documentLocked.value = true;
        await nextTick();

        expect(saveButton().attributes('disabled')).toBeUndefined();
        expect(saveButton().attributes('title')).toBe('حفظ');

        await saveButton().trigger('click');
        await flushPromises();

        expect(h.save).toHaveBeenCalledWith({ mode: 'autosave', summary: undefined });
    });

    it('disables saving and shows the status for ephemeral nodes and refuses the save handler', async () => {
        const wrapper = mountLayout({
            content_node: { id: 'local-segment', slug: 'local-segment', title: 'Local', content: '<p>local</p>' },
            active_child_id: 'local-segment',
        });
        wrappers.push(wrapper);
        await flushPromises();

        const saveButton = wrapper.findAll('button').find((button) => button.text().trim() === 'حفظ')!;

        expect(saveButton.attributes('disabled')).toBeDefined();
        expect(saveButton.attributes('title')).toBe('لا يمكن حفظ عقدة مؤقتة');
        expect(wrapper.find('[role="status"]').text()).toContain('عقدة مؤقتة');

        await saveButton.trigger('click');
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
        await flushPromises();

        expect(h.save).not.toHaveBeenCalled();
    });

    it('disables version history in full view and for the full node or no current node', async () => {
        const fullView = mountLayout({ is_full_view: true, content_node: null });
        wrappers.push(fullView);
        await flushPromises();

        const fullViewHistory = fullView.find('button[aria-label="سجل النسخ"]');

        expect(fullViewHistory.attributes('disabled')).toBeDefined();
        expect(fullViewHistory.attributes('title')).toBe('سجل النسخ متاح للعقدة المفردة فقط');
        await fullViewHistory.trigger('click');
        await flushPromises();

        expect(h.loadHistory).not.toHaveBeenCalled();
        expect(fullView.find('[data-test="history-panel"]').exists()).toBe(false);

        useEditorStore().loadDocument(null, null, [], {});

        const noNode = mountLayout({ content_node: null, active_child_id: null });
        wrappers.push(noNode);
        await flushPromises();

        const noNodeHistory = noNode.find('button[aria-label="سجل النسخ"]');

        expect(noNodeHistory.attributes('disabled')).toBeDefined();
        await noNodeHistory.trigger('click');
        await flushPromises();
        expect(h.loadHistory).not.toHaveBeenCalled();

        const store = useEditorStore();
        store.loadDocument(ENTITY, { id: 'full', title: 'Full', content: '<p>full</p>' });
        await nextTick();

        expect(noNodeHistory.attributes('disabled')).toBeDefined();
        await noNodeHistory.trigger('click');
        await flushPromises();
        expect(h.loadHistory).not.toHaveBeenCalled();
    });

    it('reloads the active node on active_child_id change only without unsaved changes', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        const store = useEditorStore();

        expect(store.currentContentNode?.id).toBe(NODE_ID);

        await wrapper.setProps({
            active_child_id: OTHER_NODE,
            content_node: { id: OTHER_NODE, slug: 'node-two', title: 'Two', content: '<p>two</p>' },
        } as never);
        await flushPromises();

        expect(store.currentContentNode?.id).toBe(OTHER_NODE);
        expect(store.content).toBe('<p>two</p>');
        expect(store.hasUnsavedChanges).toBe(false);
        expect(h.acquireStudio).toHaveBeenCalledWith(OTHER_NODE);

        store.updateContent('<p>dirty</p>');

        await wrapper.setProps({
            active_child_id: NODE_ID,
            content_node: baseProps().content_node,
        } as never);
        await flushPromises();

        expect(store.currentContentNode?.id).toBe(OTHER_NODE);
        expect(store.content).toBe('<p>dirty</p>');
        expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Ignoring server node sync'));
    });

    it('navigates to a child after a successful flush', async () => {
        const nodes = [
            {
                id: OTHER_NODE,
                parent_id: null,
                title: 'Two',
                slug: 'node-two',
                node_type: 'segment',
                node_type_label: 'مقطع',
                order: 1,
                depth: 0,
                is_leaf: true,
                start_ms: null,
                end_ms: null,
                content_hash: null,
            },
        ];
        const wrapper = mountLayout({ nodes });
        wrappers.push(wrapper);
        await flushPromises();

        const store = useEditorStore();
        const save = vi.spyOn(store, 'save').mockResolvedValue(true);

        store.updateContent('<p>dirty</p>');
        await wrapper.find('[data-test="editor-navigate"]').trigger('click');
        await flushPromises();

        expect(save).toHaveBeenCalledWith({ mode: 'autosave', silent: true });
        expect(h.confirm).not.toHaveBeenCalled();
        expect(router.get).toHaveBeenCalledWith(
            `/studio/audio/audio-one/${OTHER_NODE}`,
            {},
            { preserveState: true, preserveScroll: true },
        );
    });

    it('stores the visual map in resource data and refreshes it when the prop changes', async () => {
        const initialMap = { segment: { tag: 'h4', behavior: 'marker' as const, label: 'مقطع' } };
        const wrapper = mountLayout({ visual_map: initialMap });
        wrappers.push(wrapper);
        await flushPromises();

        const store = useEditorStore();

        expect(store.resourceData?.visual_map).toEqual(initialMap);

        const updatedMap = {
            segment: { tag: 'h4', behavior: 'marker' as const, label: 'مقطع' },
            scene: { tag: 'h4', behavior: 'marker' as const, label: 'مشهد' },
        };

        await wrapper.setProps({ visual_map: updatedMap } as never);
        await flushPromises();

        expect(store.resourceData?.visual_map).toEqual(updatedMap);
    });

    it('flushes dirty content before releasing locks during teardown', async () => {
        const wrapper = mountLayout();
        wrappers.push(wrapper);
        await flushPromises();

        const store = useEditorStore();
        store.updateContent('<p>dirty on teardown</p>');

        let resolveSave: (value: boolean) => void = () => {};
        const save = vi.spyOn(store, 'save').mockImplementation(
            () =>
                new Promise<boolean>((resolve) => {
                    resolveSave = resolve;
                }),
        );
        h.releaseStudio.mockClear();
        h.releaseDocument.mockClear();

        wrappers.pop();
        wrapper.unmount();
        await flushPromises();

        expect(save).toHaveBeenCalledWith({ mode: 'autosave', silent: true });
        expect(h.releaseStudio).not.toHaveBeenCalled();
        expect(h.releaseDocument).not.toHaveBeenCalled();

        resolveSave(true);
        await flushPromises();

        expect(h.releaseStudio).toHaveBeenCalledWith({ keepalive: true });
        expect(h.releaseDocument).toHaveBeenCalledWith({ keepalive: true });
    });
});
