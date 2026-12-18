// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import type { NodeSummary, StudioEntity } from '../../../composables/studioContracts';
import EditorPane from '../EditorPane.vue';
import ReferencePane from '../ReferencePane.vue';

const NODE_ID = '11111111-1111-4111-8111-111111111111';
const SEGMENT = { id: 'seg-1', slug: 'seg-1', title: 'مقطع' };

const ENTITY: StudioEntity = {
    id: 'entity-1',
    entity_type: 'video',
    title: 'Clip',
    slug: 'clip',
    label: 'فيديو',
    is_media: true,
    duration_ms: 120_000,
    stream_url: null,
    file_path: null,
};

const NODE: NodeSummary = {
    id: NODE_ID,
    parent_id: null,
    title: 'المقطع الأول',
    slug: 'node-one',
    node_type: 'segment',
    node_type_label: 'مقطع',
    order: 1,
    depth: 0,
    is_leaf: true,
    start_ms: 5_000,
    end_ms: 10_000,
    content_hash: 'hash-1',
};

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(jsonResponse({ message: 'ok' }));
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('Studio pane deleted forwarding', () => {
    it('navigates from the reference tree and shows the active node details', async () => {
        const wrapper = mount(ReferencePane, {
            props: {
                entity: ENTITY,
                nodes: [NODE],
                activeChildId: NODE_ID,
            },
        });

        expect(wrapper.text()).toContain('شجرة المحتوى');
        expect(wrapper.text()).toContain('1 عقدة');
        expect(wrapper.text()).toContain('المقطع الأول');
        expect(wrapper.text()).toContain('hash-1');

        await wrapper.find('li button').trigger('click');

        expect(wrapper.emitted('navigate')).toEqual([[NODE_ID]]);
    });

    it('forwards deleted from the player through EditorPane after confirmation', async () => {
        const wrapper = mount(EditorPane, {
            props: { entity: ENTITY },
            global: {
                stubs: {
                    MediaPlayer: {
                        name: 'MediaPlayer',
                        emits: ['delete-segment', 'update-segment', 'add-segment', 'segment-change', 'navigate-full'],
                        template: '<div data-test="media-player" />',
                    },
                    EditorSurface: { name: 'EditorSurface', template: '<div />' },
                    EditorToolbar: { name: 'EditorToolbar', template: '<div />' },
                    FootnoteEditor: { name: 'FootnoteEditor', template: '<div />' },
                    AudioSegmentEditor: { name: 'AudioSegmentEditor', template: '<div />' },
                    VideoSceneEditor: { name: 'VideoSceneEditor', template: '<div />' },
                },
            },
        });

        wrapper.findComponent({ name: 'MediaPlayer' }).vm.$emit('delete-segment', SEGMENT);
        await flushPromises();

        const confirm = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).at(-1);

        expect(confirm?.textContent).toBe('حذف');

        confirm!.click();
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/segments/seg-1',
            expect.objectContaining({ method: 'DELETE' }),
        );
        expect(wrapper.emitted('deleted')).toHaveLength(1);

        wrapper.unmount();
    });

    it('does not delete or emit when the confirmation is refused', async () => {
        const wrapper = mount(EditorPane, {
            props: { entity: ENTITY },
            global: {
                stubs: {
                    MediaPlayer: {
                        name: 'MediaPlayer',
                        emits: ['delete-segment', 'update-segment', 'add-segment', 'segment-change', 'navigate-full'],
                        template: '<div data-test="media-player" />',
                    },
                    EditorSurface: { name: 'EditorSurface', template: '<div />' },
                    EditorToolbar: { name: 'EditorToolbar', template: '<div />' },
                    FootnoteEditor: { name: 'FootnoteEditor', template: '<div />' },
                    AudioSegmentEditor: { name: 'AudioSegmentEditor', template: '<div />' },
                    VideoSceneEditor: { name: 'VideoSceneEditor', template: '<div />' },
                },
            },
        });

        wrapper.findComponent({ name: 'MediaPlayer' }).vm.$emit('delete-segment', SEGMENT);
        await flushPromises();

        const cancel = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).at(0);

        expect(cancel?.textContent).toBe('إلغاء');

        cancel!.click();
        await flushPromises();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(wrapper.emitted('deleted')).toBeUndefined();

        wrapper.unmount();
    });
});
