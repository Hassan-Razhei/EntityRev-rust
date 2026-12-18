import { nextTick, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useVersionSummaries } from '../useVersionSummaries';

const NODE_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_NODE_ID = '22222222-2222-4222-8222-222222222222';

const VERSIONS = [
    {
        version_number: 2,
        created_at: '2026-12-07T12:00:00+00:00',
        change_summary: 'تصحيح سقط',
        title: 'فصل',
        word_count: 12,
        char_count: 48,
        content_hash: 'hash-2',
    },
];

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const options = (overrides: Record<string, unknown> = {}) => ({
    type: 'book',
    slug: 'book-one',
    nodeId: NODE_ID,
    ...overrides,
});

describe('useVersionSummaries', () => {
    it('loads the lightweight summaries from the dedicated endpoint', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ contentVersions: VERSIONS, contentVersionsCount: 12 }));
        const summaries = useVersionSummaries(options());

        await expect(summaries.load()).resolves.toBe(true);

        expect(fetchMock).toHaveBeenCalledWith(
            `/studio/book/book-one/${NODE_ID}/versions`,
            expect.objectContaining({ method: 'GET' }),
        );
        expect(summaries.versions.value).toEqual(VERSIONS);
        expect(summaries.count.value).toBe(12);
        expect(summaries.isLoading.value).toBe(false);
    });

    it('does not request summaries when there is no current node', async () => {
        const summaries = useVersionSummaries(options({ nodeId: null }));

        await expect(summaries.load()).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('records a load error and returns false', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'تعذر تحميل السجل' }, false, 500));
        const summaries = useVersionSummaries(options());

        await expect(summaries.load()).resolves.toBe(false);

        expect(summaries.error.value).toBe('تعذر تحميل السجل');
        expect(summaries.isLoading.value).toBe(false);
    });

    it('resets the summaries when the node changes', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ contentVersions: VERSIONS, contentVersionsCount: 12 }));

        const nodeId = ref(NODE_ID);
        const summaries = useVersionSummaries(options({ nodeId }));

        await summaries.load();

        expect(summaries.versions.value).toEqual(VERSIONS);

        nodeId.value = OTHER_NODE_ID;
        await nextTick();

        expect(summaries.versions.value).toEqual([]);
        expect(summaries.count.value).toBe(0);
        expect(summaries.error.value).toBeNull();
    });

    it('syncs the summaries when the page props are refreshed', async () => {
        const initialVersions = ref<typeof VERSIONS>([]);
        const initialCount = ref(0);

        const summaries = useVersionSummaries(options({ initialVersions, initialCount }));

        initialVersions.value = VERSIONS;
        initialCount.value = 12;
        await nextTick();

        expect(summaries.versions.value).toEqual(VERSIONS);
        expect(summaries.count.value).toBe(12);
    });

    it('keeps the summaries of the latest request only', async () => {
        let resolveFirst: (value: Response) => void = () => {};
        fetchMock.mockReturnValueOnce(
            new Promise<Response>((resolve) => {
                resolveFirst = resolve;
            }),
        );

        const nodeId = ref(NODE_ID);
        const summaries = useVersionSummaries(options({ nodeId }));
        const first = summaries.load();

        nodeId.value = OTHER_NODE_ID;
        await nextTick();

        fetchMock.mockResolvedValueOnce(jsonResponse({ contentVersions: [], contentVersionsCount: 0 }));
        await summaries.load();

        resolveFirst(jsonResponse({ contentVersions: VERSIONS, contentVersionsCount: 12 }));

        await expect(first).resolves.toBe(false);
        expect(summaries.versions.value).toEqual([]);
    });
});
