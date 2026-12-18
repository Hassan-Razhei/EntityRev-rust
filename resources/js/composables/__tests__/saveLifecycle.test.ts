import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorStore } from '../editorStore';
import { useStudioLock } from '../studioLock';

const NODE_A = '11111111-1111-4111-8111-111111111111';
const NODE_B = '22222222-2222-4222-8222-222222222222';
const SAVED_AT = '2026-12-12T09:00:00+00:00';

const CONFLICT_PAYLOAD = {
    message: 'القفل محجوز لمستخدم آخر',
    code: 'lock_conflict',
    locked_by: '33333333-3333-4333-8333-333333333333',
};

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

const deferred = () => {
    let resolve: (value: Response) => void = () => {};
    const promise = new Promise<Response>((res) => {
        resolve = res;
    });

    return { promise, resolve };
};

const pmNode = (type: string, attrs: Record<string, unknown> = {}, children: unknown[] = []) => ({
    type: { name: type },
    attrs,
    textContent: '',
    marks: [],
    content: { forEach: (callback: (child: unknown) => void) => children.forEach(callback) },
    toJSON: () => ({ type }),
});

const pmDoc = (nodes: unknown[]) => ({ forEach: (callback: (node: unknown) => void) => nodes.forEach(callback) });

let fetchMock: ReturnType<typeof vi.fn>;

const store = () => useEditorStore();

const loadNode = (nodeId: string, content = '<p>old</p>') =>
    store().loadDocument(
        { id: 'entity-1', slug: 'book-one', children: [{ id: nodeId }] },
        { id: nodeId, title: 'فصل', content },
    );

const grantLock = (nodeId: string) => {
    const lock = useStudioLock();

    lock.status.value = 'locked';
    lock.lockToken.value = 'token-a';
    lock.nodeId.value = nodeId;
};

const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body as string) as Record<string, any>;

beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    useStudioLock().reset();
    store().setEditor(null);
    store().setDocumentLockToken(null);
    store().setEditorMode('book');
    loadNode(NODE_A);
    grantLock(NODE_A);
});

afterEach(() => {
    store().setEditor(null);
    useStudioLock().reset();
    vi.unstubAllGlobals();
});

describe('editor store save lifecycle', () => {
    it('tracks dirty state against the last saved snapshot', async () => {
        expect(store().hasUnsavedChanges).toBe(false);

        store().updateContent('<p>new</p>');
        expect(store().hasUnsavedChanges).toBe(true);

        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(store().save({ mode: 'milestone' })).resolves.toBe(true);

        expect(store().hasUnsavedChanges).toBe(false);
        expect(store().lastSaved).toBeInstanceOf(Date);
        expect(store().lastSaveMessage).toBe('تم الحفظ بنجاح');

        const [url, init] = fetchMock.mock.calls[0];

        expect(url).toBe(`/studio/book/book-one/${NODE_A}/save`);
        expect(JSON.parse(init.body).content).toEqual({ html: '<p>new</p>' });
        expect(JSON.parse(init.body).save_mode).toBe('milestone');
    });

    it('shares one request between concurrent save calls', async () => {
        store().updateContent('<p>new</p>');

        const request = deferred();
        fetchMock.mockReturnValueOnce(request.promise);

        const first = store().save({ mode: 'milestone' });
        const second = store().save({ mode: 'milestone' });

        expect(fetchMock).toHaveBeenCalledTimes(1);

        request.resolve(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(first).resolves.toBe(true);
        await expect(second).resolves.toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('does not apply a stale save response to a newly loaded node', async () => {
        store().updateContent('<p>node-a-edited</p>');

        const request = deferred();
        fetchMock.mockReturnValueOnce(request.promise);

        const savePromise = store().save({ mode: 'milestone' });

        loadNode(NODE_B, '<p>node-b</p>');
        grantLock(NODE_B);

        request.resolve(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(savePromise).resolves.toBe(false);

        expect(store().currentContentNode?.id).toBe(NODE_B);
        expect(store().content).toBe('<p>node-b</p>');
        expect(store().currentContentNode?.content).toBe('<p>node-b</p>');
        expect(store().lastSaveMessage).toBe('تم تجاهل استجابة حفظ قديمة بعد تغيير العقدة.');
    });

    it('takes one editor snapshot per save and splits footnote bodies out', async () => {
        const json = {
            type: 'doc',
            content: [
                {
                    type: 'paragraph',
                    content: [
                        {
                            type: 'text',
                            text: 'x',
                            marks: [{ type: 'scientificFootnote', attrs: { id: 'f1', content_json: { type: 'doc' } } }],
                        },
                    ],
                },
            ],
        };

        const editor = {
            getHTML: vi.fn(() => '<p>editor</p>'),
            getText: vi.fn(() => 'editor text'),
            getJSON: vi.fn(() => json),
            state: { doc: null },
            on: vi.fn(),
            off: vi.fn(),
        };

        store().setEditor(editor as never);
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(store().save({ mode: 'milestone' })).resolves.toBe(true);

        expect(editor.getHTML).toHaveBeenCalledTimes(1);
        expect(editor.getText).toHaveBeenCalledTimes(1);
        expect(editor.getJSON).toHaveBeenCalledTimes(1);

        const body = sentBody();

        expect(body.content).toEqual({
            html: '<p>editor</p>',
            json: {
                type: 'doc',
                content: [
                    {
                        type: 'paragraph',
                        content: [
                            {
                                type: 'text',
                                text: 'x',
                                marks: [{ type: 'scientificFootnote', attrs: { id: 'f1', content_json: null } }],
                            },
                        ],
                    },
                ],
            },
            text: 'editor text',
        });
        expect(body.footnotes).toEqual({ f1: { type: 'doc' } });
    });

    it('saves a full view with the document lock, base hashes and per-segment JSON', async () => {
        const html = `<h2 class="structure-marker" data-id="${NODE_A}" data-content-hash="hash-a">A</h2><p>x</p>`;

        store().loadDocument({ id: 'entity-1', slug: 'book-one' }, { id: 'full', title: 'Full', content: html });
        store().setDocumentLockToken('doc-token');

        const marker = pmNode('heading', { class: 'structure-marker', 'data-id': NODE_A });
        const body = pmNode('paragraph');
        const editor = {
            getHTML: () => html,
            getText: () => 'A x',
            getJSON: () => ({ type: 'doc', content: [] }),
            state: { doc: pmDoc([marker, body]) },
            on: vi.fn(),
            off: vi.fn(),
        };

        store().setEditor(editor as never);
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok', full_content: html }));

        await expect(store().save()).resolves.toBe(true);

        const [url] = fetchMock.mock.calls[0];
        const sent = sentBody();

        expect(url).toBe('/studio/book/book-one/save');
        expect(sent.document_lock_token).toBe('doc-token');
        expect(sent.base_content_hashes).toEqual({ [NODE_A]: 'hash-a' });
        expect(sent.segments).toEqual([{ id: NODE_A, json: [{ type: 'paragraph' }] }]);
        expect(sent.json_content).toEqual({ type: 'doc', content: [] });
        expect(sent.plain_text).toBe('A x');
        expect(store().fullContent).toBe(html);
    });

    it('refuses to save an ephemeral node', async () => {
        loadNode('seg-1700000000000', '<p>local</p>');

        await expect(store().save()).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(store().lastSaveMessage).toBe('لا يمكن حفظ عقدة مؤقتة — افتح العقدة المحفوظة أولاً.');
        expect(store().lastSaveIsError).toBe(true);
    });

    it('refuses to save a node without its active lock', async () => {
        useStudioLock().reset();

        await expect(store().save()).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(store().lastSaveMessage).toBe('لا يمكن الحفظ: لا يوجد قفل نشط لهذه العقدة.');
    });

    it('refuses to save a full view without the document lock', async () => {
        store().loadDocument({ id: 'entity-1', slug: 'book-one' }, { id: 'full', title: 'Full', content: '<p>x</p>' });
        store().setDocumentLockToken(null);

        await expect(store().save()).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(store().lastSaveMessage).toBe('لا يمكن الحفظ: قفل المستند غير نشط — أعد المحاولة.');
    });

    it('records a lock conflict on a 423 response', async () => {
        store().updateContent('<p>new</p>');
        fetchMock.mockResolvedValueOnce(jsonResponse(CONFLICT_PAYLOAD, false, 423));

        await expect(store().save()).resolves.toBe(false);

        const lock = useStudioLock();

        expect(lock.conflict.value).toMatchObject({ message: CONFLICT_PAYLOAD.message });
        expect(lock.status.value).toBe('conflict');
        expect(store().lastSaveMessage).toBe('تعذر الحفظ: القفل محجوز لمستخدم آخر');
        expect(store().lastSaveIsError).toBe(true);
    });

    it('surfaces the server message when the save fails', async () => {
        store().updateContent('<p>new</p>');
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'خطأ في الخادم' }, false, 500));

        await expect(store().save()).resolves.toBe(false);

        expect(store().lastSaveMessage).toBe('فشل الحفظ: خطأ في الخادم');
        expect(store().lastSaveIsError).toBe(true);
        expect(store().isSaving).toBe(false);
    });

    it('reports multiple revisions from one save', async () => {
        store().updateContent('<p>new</p>');
        fetchMock.mockResolvedValueOnce(jsonResponse({ revisions: [{ version_number: 3 }, { version_number: 2 }] }));

        await expect(store().save()).resolves.toBe(true);

        expect(store().lastSaveMessage).toBe('تم الحفظ — 2 مراجعات');
        expect(store().lastRevisions).toHaveLength(2);
        expect(store().lastRevision).toEqual({ version_number: 3 });
    });
});
