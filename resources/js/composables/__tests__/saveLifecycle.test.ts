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
    store().lastSaved = null;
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

    it('resets the previous save status and bumps the generation when loading a node', async () => {
        store().updateContent('<p>new</p>');
        fetchMock.mockResolvedValueOnce(
            jsonResponse({ message: 'ok', last_saved: SAVED_AT, revision: { version_number: 4 } }),
        );

        await expect(store().save({ mode: 'milestone' })).resolves.toBe(true);

        expect(store().lastSaveMessage).toBe('تم الحفظ — مراجعة #4');

        const generation = store().saveGeneration;

        loadNode(NODE_B, '<p>node-b</p>');

        expect(store().saveGeneration).toBe(generation + 1);
        expect(store().currentContentNode?.id).toBe(NODE_B);
        expect(store().content).toBe('<p>node-b</p>');
        expect(store().hasUnsavedChanges).toBe(false);
        expect(store().lastSaveMessage).toBeNull();
        expect(store().lastSaveIsError).toBe(false);
        expect(store().lastRevision).toBeNull();
        expect(store().lastRevisions).toEqual([]);

        store().updateContent('<p>broken</p>');
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'خطأ في الخادم' }, false, 500));

        await expect(store().save()).resolves.toBe(false);

        expect(store().lastSaveIsError).toBe(true);

        const failedGeneration = store().saveGeneration;

        loadNode(NODE_A, '<p>node-a</p>');

        expect(store().saveGeneration).toBe(failedGeneration + 1);
        expect(store().lastSaveIsError).toBe(false);
        expect(store().lastSaveMessage).toBeNull();
    });

    it('refuses an ephemeral-flagged node and a slug identifier without a request', async () => {
        loadNode(NODE_A);
        store().currentContentNode = { ...store().currentContentNode!, isEphemeral: true };
        store().updateContent('<p>local</p>');

        await expect(store().save({ mode: 'milestone' })).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(store().lastSaveMessage).toBe('لا يمكن حفظ عقدة مؤقتة — افتح العقدة المحفوظة أولاً.');
        expect(store().lastSaveIsError).toBe(true);

        loadNode('chapter-one', '<p>slug</p>');
        store().updateContent('<p>slug edit</p>');

        await expect(store().save()).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(store().lastSaveMessage).toBe('لا يمكن حفظ عقدة مؤقتة — افتح العقدة المحفوظة أولاً.');
        expect(store().lastSaveIsError).toBe(true);
    });

    it('keeps the ephemeral refusal silent for silent saves', async () => {
        loadNode(NODE_A);
        store().currentContentNode = { ...store().currentContentNode!, isEphemeral: true };

        await expect(store().save({ mode: 'autosave', silent: true })).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(store().lastSaveMessage).toBeNull();
        expect(store().lastSaveIsError).toBe(true);
    });

    it('refuses a node whose active lock belongs to another node', async () => {
        grantLock(NODE_B);

        await expect(store().save({ mode: 'milestone' })).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(store().lastSaveMessage).toBe('لا يمكن الحفظ: لا يوجد قفل نشط لهذه العقدة.');
        expect(store().lastSaveIsError).toBe(true);
    });

    it('stays silent when an autosave is blocked without a lock', async () => {
        useStudioLock().reset();

        await expect(store().save({ mode: 'autosave', silent: true })).resolves.toBe(false);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(store().lastSaveMessage).toBeNull();
    });

    it('sends title, summary, default autosave mode and the matching node lock', async () => {
        store().updateContent('<p>new</p>');
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(store().save({ summary: 'ملخص الحفظ' })).resolves.toBe(true);

        const [url] = fetchMock.mock.calls[0];
        const sent = sentBody();

        expect(url).toBe(`/studio/book/book-one/${NODE_A}/save`);
        expect(sent.title).toBe('فصل');
        expect(sent.summary).toBe('ملخص الحفظ');
        expect(sent.save_mode).toBe('autosave');
        expect(sent.lock_token).toBe('token-a');
        expect(sent.content).toEqual({ html: '<p>new</p>' });
        expect(sent).not.toHaveProperty('document_lock_token');
        expect(sent).not.toHaveProperty('lock_node_id');
        expect(sent).not.toHaveProperty('footnotes');
    });

    it('omits node lock fields from a full-view save without a node lock', async () => {
        useStudioLock().reset();
        const html = `<h4 class="structure-marker" data-id="${NODE_A}" data-content-hash="hash-a">A</h4>`;
        store().loadDocument({ id: 'entity-1', slug: 'book-one' }, { id: 'full', title: 'Full', content: html });
        store().setDocumentLockToken('doc-token');
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(store().save()).resolves.toBe(true);

        const sent = sentBody();

        expect(sent.save_mode).toBe('autosave');
        expect(sent.document_lock_token).toBe('doc-token');
        expect(sent).not.toHaveProperty('lock_token');
        expect(sent).not.toHaveProperty('lock_node_id');
    });

    it('sends full-view segments with footnotes, filters non-UUID ids and resets base hashes', async () => {
        const SEGMENT_B = '33333333-3333-4333-8333-333333333333';
        const html = `<h4 class="structure-marker" data-id="${NODE_A}" data-content-hash="hash-a">A</h4><p>x</p>`;
        const updatedHtml = `<h4 class="structure-marker" data-id="${NODE_A}" data-content-hash="hash-new">A</h4><p>y</p>`;
        const segmentFootnote = { type: 'doc', content: [{ type: 'paragraph' }] };
        const topFootnote = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'top' }] }] };
        const paragraphJson = {
            type: 'paragraph',
            content: [
                {
                    type: 'text',
                    text: '[1]',
                    marks: [
                        {
                            type: 'scientificFootnote',
                            attrs: { id: 'f-seg', content_json: segmentFootnote },
                        },
                    ],
                },
            ],
        };
        const topJson = {
            type: 'doc',
            content: [
                {
                    type: 'paragraph',
                    content: [
                        {
                            type: 'text',
                            text: '[2]',
                            marks: [
                                {
                                    type: 'scientificFootnote',
                                    attrs: { id: 'f-top', content_json: topFootnote },
                                },
                            ],
                        },
                    ],
                },
            ],
        };

        store().loadDocument({ id: 'entity-1', slug: 'book-one' }, { id: 'full', title: 'Full', content: html });
        store().setDocumentLockToken('doc-token');

        const markerA = {
            ...pmNode('heading', { class: 'structure-marker', 'data-id': NODE_A }),
            textContent: 'الفصل الأول:',
        };
        const body = { ...pmNode('paragraph'), toJSON: () => paragraphJson };
        const localMarker = {
            ...pmNode('heading', { class: 'structure-marker', 'data-id': 'local-segment' }),
            textContent: 'محلي',
        };
        const localBody = {
            ...pmNode('paragraph'),
            toJSON: () => ({ type: 'paragraph', content: [{ type: 'text', text: 'local' }] }),
        };
        const markerB = {
            ...pmNode('heading', { class: 'structure-marker', 'data-id': SEGMENT_B }),
            textContent: 'الثاني',
        };

        const editor = {
            getHTML: () => html,
            getText: () => 'A x',
            getJSON: () => topJson,
            state: { doc: pmDoc([markerA, body, localMarker, localBody, markerB]) },
            on: vi.fn(),
            off: vi.fn(),
        };

        store().setEditor(editor as never);
        fetchMock.mockResolvedValueOnce(
            jsonResponse({ message: 'ok', last_saved: SAVED_AT, full_content: updatedHtml }),
        );

        await expect(store().save({ mode: 'milestone' })).resolves.toBe(true);

        const sent = sentBody();

        expect(sent.document_lock_token).toBe('doc-token');
        expect(sent.lock_token).toBe('token-a');
        expect(sent.lock_node_id).toBe(NODE_A);
        expect(sent.base_content_hashes).toEqual({ [NODE_A]: 'hash-a' });
        expect(sent.footnotes).toEqual({ 'f-top': topFootnote });
        expect(sent.json_content.content[0].content[0].marks[0].attrs.content_json).toBeNull();
        expect(sent.plain_text).toBe('A x');
        expect(sent.segments).toEqual([
            {
                id: NODE_A,
                title: 'الفصل الأول',
                json: [
                    {
                        type: 'paragraph',
                        content: [
                            {
                                type: 'text',
                                text: '[1]',
                                marks: [{ type: 'scientificFootnote', attrs: { id: 'f-seg', content_json: null } }],
                            },
                        ],
                    },
                ],
                footnotes: { 'f-seg': segmentFootnote },
            },
            {
                id: SEGMENT_B,
                title: 'الثاني',
                json: [],
            },
        ]);
        expect(store().fullContent).toBe(updatedHtml);
        expect(store().baseContentHashes).toEqual({ [NODE_A]: 'hash-new' });
    });

    it('ignores a stale save response after the same node is reloaded', async () => {
        store().updateContent('<p>edited</p>');

        const request = deferred();
        fetchMock.mockReturnValueOnce(request.promise);

        const savePromise = store().save({ mode: 'milestone' });

        loadNode(NODE_A, '<p>reloaded</p>');
        grantLock(NODE_A);

        request.resolve(
            jsonResponse({
                message: 'ok',
                last_saved: SAVED_AT,
                revision: { version_number: 9 },
            }),
        );

        await expect(savePromise).resolves.toBe(false);

        expect(store().currentContentNode?.id).toBe(NODE_A);
        expect(store().content).toBe('<p>reloaded</p>');
        expect(store().lastRevision).toBeNull();
        expect(store().lastRevisions).toEqual([]);
        expect(store().lastSaved).toBeNull();
        expect(store().lastSaveMessage).toBe('تم تجاهل استجابة حفظ قديمة بعد تغيير العقدة.');
    });

    it('records a single revision and syncs the saved node and entity child', async () => {
        const revision = {
            id: 'revision-uuid',
            node_type: 'content_node',
            node_id: NODE_A,
            version_number: 7,
            content_hash: 'hash',
            title: 'فصل',
            content_html: '<p>new</p>',
            content_json: null,
            plain_text: 'new',
            word_count: 1,
            char_count: 3,
            change_summary: null,
            created_by: null,
            created_at: SAVED_AT,
        };

        store().loadDocument(
            {
                id: 'entity-1',
                slug: 'book-one',
                children: [
                    {
                        id: NODE_A,
                        title: 'قديم',
                        content: '<p>old</p>',
                        content_html: '<p>old</p>',
                        html_content: '<p>old</p>',
                    },
                ],
            },
            { id: NODE_A, title: 'فصل', content: '<p>old</p>' },
        );
        grantLock(NODE_A);
        store().updateContent('<p>new</p>');
        store().setTitle('عنوان جديد');

        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok', last_saved: SAVED_AT, revision }));

        await expect(store().save({ mode: 'milestone' })).resolves.toBe(true);

        expect(store().lastRevision).toEqual(revision);
        expect(store().lastRevisions).toEqual([revision]);
        expect(store().lastSaveMessage).toBe('تم الحفظ — مراجعة #7');
        expect(store().lastSaved).toEqual(new Date(SAVED_AT));
        expect(store().hasUnsavedChanges).toBe(false);
        expect(store().currentContentNode?.content).toBe('<p>new</p>');
        expect(store().currentContentNode?.content_html).toBe('<p>new</p>');
        expect(store().currentContentNode?.html_content).toBe('<p>new</p>');
        expect(store().currentContentNode?.title).toBe('عنوان جديد');

        const child = store().currentEntity?.children?.[0];

        expect(child).toMatchObject({
            title: 'عنوان جديد',
            content: '<p>new</p>',
            content_html: '<p>new</p>',
            html_content: '<p>new</p>',
        });
    });

    it('surfaces validation and network failures with a readable message', async () => {
        store().updateContent('<p>new</p>');
        fetchMock.mockResolvedValueOnce(
            jsonResponse({ message: 'البيانات غير صالحة.', errors: { title: ['العنوان مطلوب'] } }, false, 422),
        );

        await expect(store().save()).resolves.toBe(false);

        expect(store().lastSaveMessage).toBe('فشل الحفظ: البيانات غير صالحة.');
        expect(store().lastSaveIsError).toBe(true);
        expect(store().isSaving).toBe(false);

        fetchMock.mockRejectedValueOnce(new Error('تعذر الاتصال'));
        store().lastSaveMessage = null;

        await expect(store().save()).resolves.toBe(false);

        expect(store().lastSaveMessage).toBe('فشل الحفظ: تعذر الاتصال');
        expect(store().lastSaveIsError).toBe(true);
        expect(store().isSaving).toBe(false);
    });

    it('ignores a stale 423 error after switching nodes and keeps the new lock intact', async () => {
        store().updateContent('<p>node-a-edited</p>');

        const request = deferred();
        fetchMock.mockReturnValueOnce(request.promise);

        const savePromise = store().save({ mode: 'milestone' });

        loadNode(NODE_B, '<p>node-b</p>');
        grantLock(NODE_B);

        request.resolve(jsonResponse(CONFLICT_PAYLOAD, false, 423));

        await expect(savePromise).resolves.toBe(false);

        const lock = useStudioLock();

        expect(store().currentContentNode?.id).toBe(NODE_B);
        expect(lock.status.value).toBe('locked');
        expect(lock.lockToken.value).toBe('token-a');
        expect(lock.nodeId.value).toBe(NODE_B);
        expect(lock.conflict.value).toBeNull();
        expect(store().lastSaveMessage).toBeNull();
        expect(store().lastSaveIsError).toBe(false);
    });

    it('ignores a stale server error without overwriting the new node status', async () => {
        store().updateContent('<p>node-a-edited</p>');

        const request = deferred();
        fetchMock.mockReturnValueOnce(request.promise);

        const savePromise = store().save({ mode: 'milestone' });

        loadNode(NODE_B, '<p>node-b</p>');
        grantLock(NODE_B);
        store().lastSaveMessage = 'رسالة العقدة الجديدة';
        store().lastSaveIsError = false;

        request.resolve(jsonResponse({ message: 'فشل قديم' }, false, 500));

        await expect(savePromise).resolves.toBe(false);

        expect(store().lastSaveMessage).toBe('رسالة العقدة الجديدة');
        expect(store().lastSaveIsError).toBe(false);
    });

    it('sends a new save for node B while node A is pending and ignores the old response', async () => {
        store().updateContent('<p>node-a-edited</p>');

        const requestA = deferred();
        fetchMock.mockReturnValueOnce(requestA.promise);

        const saveA = store().save({ mode: 'milestone' });

        loadNode(NODE_B, '<p>node-b</p>');
        grantLock(NODE_B);
        store().updateContent('<p>node-b-edited</p>');

        const requestB = deferred();
        fetchMock.mockReturnValueOnce(requestB.promise);

        const saveB = store().save({ mode: 'milestone' });

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(fetchMock.mock.calls[1][0]).toBe(`/studio/book/book-one/${NODE_B}/save`);
        expect(store().isSaving).toBe(true);
        expect(store().inFlightSave).toBe(saveB);

        requestA.resolve(jsonResponse(CONFLICT_PAYLOAD, false, 423));

        await expect(saveA).resolves.toBe(false);

        expect(store().isSaving).toBe(true);
        expect(store().inFlightSave).toBe(saveB);
        expect(useStudioLock().status.value).toBe('locked');
        expect(useStudioLock().conflict.value).toBeNull();
        expect(store().currentContentNode?.id).toBe(NODE_B);

        requestB.resolve(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(saveB).resolves.toBe(true);

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(store().isSaving).toBe(false);
        expect(store().content).toBe('<p>node-b-edited</p>');
        expect(store().hasUnsavedChanges).toBe(false);
        expect(store().lastSaveMessage).toBe('تم الحفظ بنجاح');
    });

    it('starts a fresh save after reloading the same node while the old save is pending', async () => {
        store().updateContent('<p>first edit</p>');

        const oldRequest = deferred();
        fetchMock.mockReturnValueOnce(oldRequest.promise);

        const oldSave = store().save({ mode: 'milestone' });

        loadNode(NODE_A, '<p>reloaded</p>');
        grantLock(NODE_A);
        store().updateContent('<p>second edit</p>');

        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(store().save({ mode: 'milestone' })).resolves.toBe(true);

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(fetchMock.mock.calls[1][0]).toBe(`/studio/book/book-one/${NODE_A}/save`);
        expect(store().content).toBe('<p>second edit</p>');
        expect(store().lastSaveMessage).toBe('تم الحفظ بنجاح');

        oldRequest.resolve(jsonResponse({ message: 'فشل قديم' }, false, 500));

        await expect(oldSave).resolves.toBe(false);

        expect(store().content).toBe('<p>second edit</p>');
        expect(store().lastSaveMessage).toBe('تم الحفظ بنجاح');
        expect(store().lastSaveIsError).toBe(false);
    });
});

describe('editor dirty tracking regressions', () => {
    it('marks title-only edits dirty and clears them after a successful save', async () => {
        expect(store().hasUnsavedChanges).toBe(false);

        store().setTitle('عنوان جديد');
        expect(store().hasUnsavedChanges).toBe(true);

        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(store().save({ mode: 'milestone' })).resolves.toBe(true);

        expect(sentBody().title).toBe('عنوان جديد');
        expect(store().hasUnsavedChanges).toBe(false);
    });

    it('keeps content edits made while a save is in flight dirty', async () => {
        store().updateContent('<p>first</p>');
        const request = deferred();
        fetchMock.mockReturnValueOnce(request.promise);

        const saving = store().save({ mode: 'milestone' });
        store().updateContent('<p>second</p>');
        request.resolve(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(saving).resolves.toBe(true);
        expect(store().savedContentSnapshot).toBe('<p>first</p>');
        expect(store().content).toBe('<p>second</p>');
        expect(store().hasUnsavedChanges).toBe(true);
    });

    it('keeps a title edit made while a save is in flight dirty', async () => {
        store().updateContent('<p>first</p>');
        const request = deferred();
        fetchMock.mockReturnValueOnce(request.promise);

        const saving = store().save({ mode: 'milestone' });
        store().setTitle('عنوان لاحق');
        request.resolve(jsonResponse({ message: 'ok', last_saved: SAVED_AT }));

        await expect(saving).resolves.toBe(true);
        expect(store().savedTitleSnapshot).toBe('فصل');
        expect(store().currentContentNode?.title).toBe('عنوان لاحق');
        expect(store().hasUnsavedChanges).toBe(true);
    });
});
