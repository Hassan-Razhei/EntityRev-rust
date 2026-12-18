import { nextTick, ref, type MaybeRef } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useStudioLock } from '../studioLock';
import { useVersionHistory } from '../useVersionHistory';

const NODE_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_NODE_ID = '22222222-2222-4222-8222-222222222222';
const LOCK_TOKEN = '64-character-lock-token';

const PREVIEW_PAYLOAD = {
    version_number: 2,
    created_at: '2026-12-07T12:00:00+00:00',
    change_summary: 'تصحيح سقط',
    title: 'فصل سجل النسخ',
    content_html: '<p>النسخة الثانية</p>',
    content_json: { type: 'doc', content: [] },
    plain_text: 'النسخة الثانية',
    word_count: 2,
    char_count: 13,
    content_hash: 'preview-hash',
};

const CONFLICT_PAYLOAD = {
    message: 'القفل محجوز لمستخدم آخر',
    code: 'lock_conflict',
    locked_by: '33333333-3333-4333-8333-333333333333',
    expires_at: '2026-12-07T12:00:45+00:00',
};

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

const historyOptions = (nodeId: MaybeRef<string | null> = NODE_ID) => ({
    type: 'manuscript',
    slug: 'book-one',
    nodeId,
});

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    useStudioLock().reset();
});

afterEach(() => {
    useStudioLock().reset();
    vi.unstubAllGlobals();
});

const grantLock = (nodeId = NODE_ID) => {
    const lock = useStudioLock();
    lock.status.value = 'locked';
    lock.lockToken.value = LOCK_TOKEN;
    lock.nodeId.value = nodeId;
};

describe('useVersionHistory', () => {
    it('loads a version preview once and caches it', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(PREVIEW_PAYLOAD));
        const history = useVersionHistory(historyOptions());

        await expect(history.loadPreview(2)).resolves.toEqual(PREVIEW_PAYLOAD);
        await expect(history.loadPreview(2)).resolves.toEqual(PREVIEW_PAYLOAD);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(
            `/studio/manuscript/book-one/${NODE_ID}/versions/2`,
            expect.objectContaining({ method: 'GET' }),
        );
        expect(history.selectedVersion.value).toBe(2);
        expect(history.preview.value).toEqual(PREVIEW_PAYLOAD);
        expect(history.isLoadingPreview.value).toBe(false);
    });

    it('rejects invalid version numbers without a request', async () => {
        const history = useVersionHistory(historyOptions());

        await expect(history.loadPreview(0)).resolves.toBeNull();
        expect(history.error.value).toBe('رقم النسخة غير صالح.');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('records a preview load error', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'تعذر تحميل المعاينة' }, false, 500));
        const history = useVersionHistory(historyOptions());

        await expect(history.loadPreview(2)).resolves.toBeNull();

        expect(history.error.value).toBe('تعذر تحميل المعاينة');
        expect(history.isLoadingPreview.value).toBe(false);
    });

    it('ignores a stale preview response after the node changes', async () => {
        let resolvePreview: (value: Response) => void = () => {};
        fetchMock.mockReturnValueOnce(
            new Promise<Response>((resolve) => {
                resolvePreview = resolve;
            }),
        );

        const nodeId = ref(NODE_ID);
        const history = useVersionHistory(historyOptions(nodeId));
        const previewPromise = history.loadPreview(2);

        nodeId.value = OTHER_NODE_ID;
        await nextTick();

        resolvePreview(jsonResponse(PREVIEW_PAYLOAD));

        await expect(previewPromise).resolves.toBeNull();
        expect(history.preview.value).toBeNull();
    });

    it('refuses to restore without an active matching lock and sends no request', async () => {
        const history = useVersionHistory(historyOptions());

        await expect(history.restore(2)).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(history.error.value).toBe('لا يوجد قفل نشط لهذه العقدة.');

        grantLock(OTHER_NODE_ID);

        await expect(history.restore(2)).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(history.error.value).toBe('لا يوجد قفل نشط لهذه العقدة.');
    });

    it('restores with the active lock token', async () => {
        grantLock();
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'تم الاسترجاع', version_number: 2 }));
        const history = useVersionHistory(historyOptions());

        await expect(history.restore(2)).resolves.toBe(true);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(
            `/studio/manuscript/book-one/${NODE_ID}/versions/2/restore`,
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ lock_token: LOCK_TOKEN }),
            }),
        );
        expect(history.isRestoring.value).toBe(false);
    });

    it('records the conflict in the shared lock state on a 423 response', async () => {
        grantLock();
        fetchMock.mockResolvedValueOnce(jsonResponse(CONFLICT_PAYLOAD, false, 423));
        const history = useVersionHistory(historyOptions());
        const lock = useStudioLock();

        await expect(history.restore(2)).resolves.toBe(false);

        expect(lock.conflict.value).toMatchObject({
            message: CONFLICT_PAYLOAD.message,
            locked_by: CONFLICT_PAYLOAD.locked_by,
        });
        expect(lock.status.value).toBe('conflict');
        expect(history.error.value).toBe(CONFLICT_PAYLOAD.message);
        expect(history.isRestoring.value).toBe(false);
    });

    it('clears the selected version and preview when the node changes', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(PREVIEW_PAYLOAD));

        const nodeId = ref(NODE_ID);
        const history = useVersionHistory(historyOptions(nodeId));

        await history.loadPreview(2);

        expect(history.preview.value).toEqual(PREVIEW_PAYLOAD);

        nodeId.value = OTHER_NODE_ID;
        await nextTick();

        expect(history.selectedVersion.value).toBeNull();
        expect(history.preview.value).toBeNull();
        expect(history.error.value).toBeNull();
    });

    it('exposes whether the held lock matches the current node', () => {
        const nodeId = ref(NODE_ID);
        const history = useVersionHistory(historyOptions(nodeId));

        expect(history.hasMatchingLock.value).toBe(false);

        grantLock(NODE_ID);
        expect(history.hasMatchingLock.value).toBe(true);

        nodeId.value = OTHER_NODE_ID;
        expect(history.hasMatchingLock.value).toBe(false);
    });
});
