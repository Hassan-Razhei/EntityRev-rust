import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorStore } from '../editorStore';
import { useMediaStore } from '../mediaStore';
import { CONTENT_NODE_TYPES } from '../studioContracts';
import { STUDIO_NODE_INSERTED_PROPS, useStudioContentProcess } from '../useStudioContentProcess';

const DEFAULT_VISUAL_MAP = Object.fromEntries(
    CONTENT_NODE_TYPES.map((type) => [type, { tag: 'h4', behavior: 'marker', label: type }]),
);

const { reloadMock } = vi.hoisted(() => ({ reloadMock: vi.fn() }));

vi.mock('@inertiajs/vue3', () => ({
    router: { reload: reloadMock },
}));

const NODE_ID = '11111111-1111-4111-8111-111111111111';

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;

const editorStore = () => useEditorStore();

const mediaStore = () => useMediaStore();

const clearSegments = () => {
    for (const segment of mediaStore().segments) {
        mediaStore().removeSegment(segment.slug ?? segment.id);
    }
};

const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body as string) as Record<string, any>;

beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    clearSegments();
    editorStore().setEditorMode('audio');
    editorStore().currentEntity = { id: 'entity-1', slug: 'clip' };
    editorStore().currentContentNode = null;
    editorStore().setResourceData({ visual_map: DEFAULT_VISUAL_MAP });
    editorStore().lastSaveMessage = null;
    editorStore().lastSaveIsError = false;

    reloadMock.mockClear();
});

afterEach(() => {
    clearSegments();
    editorStore().currentEntity = null;
    editorStore().setResourceData(null);
    vi.unstubAllGlobals();
});

describe('useStudioContentProcess insertNode', () => {
    it('returns a failure and rolls back the optimistic segment when persistence fails', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'خطأ في الخادم' }, false, 500));

        const result = await useStudioContentProcess().insertNode('segment', 'مقطع', 5);

        expect(result.ok).toBe(false);
        expect(result.message).toContain('فشل');
        expect(mediaStore().segments).toHaveLength(0);
        expect(editorStore().lastSaveMessage).toContain('فشل');
        expect(editorStore().lastSaveIsError).toBe(true);
    });

    it('keeps the optimistic segment while the request is pending and clears it after success', async () => {
        let resolveFetch: (value: Response) => void = () => {};
        fetchMock.mockReturnValueOnce(
            new Promise<Response>((resolve) => {
                resolveFetch = resolve;
            }),
        );

        const insert = useStudioContentProcess().insertNode('segment', 'مقطع', 5);

        expect(mediaStore().segments).toHaveLength(1);
        expect(mediaStore().segments[0].slug).toMatch(/^seg-/);

        resolveFetch(jsonResponse({ message: 'ok' }));

        const result = await insert;

        expect(result.ok).toBe(true);
        expect(mediaStore().segments).toHaveLength(0);
        expect(editorStore().lastSaveIsError).toBe(false);
        expect(reloadMock).toHaveBeenCalledWith({ only: [...STUDIO_NODE_INSERTED_PROPS] });
        expect(fetchMock).toHaveBeenCalledWith('/studio/audio/clip/nodes', expect.objectContaining({ method: 'POST' }));
        expect(sentBody()).toEqual({ type: 'segment', title: 'مقطع', time: 5 });
    });

    it('returns a failure when no entity is selected', async () => {
        editorStore().currentEntity = null;

        const result = await useStudioContentProcess().insertNode('segment', 'مقطع', 5);

        expect(result).toEqual({ ok: false, message: 'تعذر تحديد الكيان.' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns a failure for an unsupported node type', async () => {
        const result = await useStudioContentProcess().insertNode('unknown', 'غير مدعوم', 5);

        expect(result).toEqual({ ok: false, message: 'نوع العنصر غير مدعوم.' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('sends the active UUID node as parent for non-media entities', async () => {
        editorStore().setEditorMode('book');
        editorStore().setResourceData({ visual_map: DEFAULT_VISUAL_MAP });
        editorStore().currentContentNode = { id: NODE_ID } as never;
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok' }));

        await useStudioContentProcess().insertNode('chapter', 'باب');

        expect(sentBody().parent_id).toBe(NODE_ID);
    });

    it('never sends a parent id for media entities', async () => {
        editorStore().currentContentNode = { id: NODE_ID } as never;
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok' }));

        await useStudioContentProcess().insertNode('segment', 'مقطع', 5);

        expect(sentBody()).not.toHaveProperty('parent_id');
    });

    it('rejects a known node type that is missing from the visual map', async () => {
        editorStore().setEditorMode('book');
        editorStore().setResourceData({
            visual_map: { chapter: { tag: 'h4', behavior: 'container', label: 'فصل' } },
        });

        const result = await useStudioContentProcess().insertNode('bab', 'باب');

        expect(result).toEqual({ ok: false, message: 'نوع العنصر غير مدعوم.' });
        expect(fetchMock).not.toHaveBeenCalled();
        expect(reloadMock).not.toHaveBeenCalled();
    });

    it('rejects insertion when the visual map is empty or the resource data is missing', async () => {
        for (const resourceData of [{ visual_map: {} }, null]) {
            editorStore().setResourceData(resourceData);

            const result = await useStudioContentProcess().insertNode('segment', 'مقطع', 5);

            expect(result).toEqual({ ok: false, message: 'نوع العنصر غير مدعوم.' });
        }

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('allows insertion when the node type is present in the visual map', async () => {
        editorStore().setResourceData({
            visual_map: { segment: { tag: 'h4', behavior: 'marker', label: 'مقطع' } },
        });
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok' }));

        const result = await useStudioContentProcess().insertNode('segment', 'مقطع', 5);

        expect(result.ok).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1])(
        'rejects an invalid media time (%s) before adding an optimistic segment',
        async (time) => {
            const result = await useStudioContentProcess().insertNode('segment', 'مقطع', time);

            expect(result.ok).toBe(false);
            expect(result.message).toContain('وقت العنصر غير صالح');
            expect(mediaStore().segments).toHaveLength(0);
            expect(fetchMock).not.toHaveBeenCalled();
            expect(reloadMock).not.toHaveBeenCalled();
        },
    );

    it('surfaces server validation errors and rolls back the optimistic segment', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'العقدة الأب لا تتبع هذا الكيان.' }, false, 422));

        const result = await useStudioContentProcess().insertNode('segment', 'مقطع', 5);

        expect(result.ok).toBe(false);
        expect(result.message).toContain('العقدة الأب لا تتبع هذا الكيان.');
        expect(mediaStore().segments).toHaveLength(0);
        expect(editorStore().lastSaveMessage).toContain('العقدة الأب لا تتبع هذا الكيان.');
        expect(editorStore().lastSaveIsError).toBe(true);
    });
});
