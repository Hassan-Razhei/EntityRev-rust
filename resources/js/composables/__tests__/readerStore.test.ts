// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const routerVisit = vi.hoisted(() => vi.fn());

vi.mock('@inertiajs/vue3', () => ({
    router: {
        visit: routerVisit,
        reload: vi.fn(),
    },
}));

import type { ReaderHierarchyNode, ReaderPageProps } from '../readerStore';

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

const node = (id: string, overrides: Partial<ReaderHierarchyNode> = {}): ReaderHierarchyNode => ({
    id,
    parent_id: null,
    title: `Node ${id}`,
    slug: id,
    node_type: 'chapter',
    order: 1,
    depth: 0,
    is_leaf: true,
    start_ms: null,
    end_ms: null,
    ...overrides,
});

const makeProps = (overrides: Partial<ReaderPageProps> = {}): ReaderPageProps => ({
    type: 'book',
    entity: {
        id: 'entity-1',
        title: 'Book One',
        subtitle: null,
        copy_symbol: null,
        slug: 'book-one',
        entity_type: 'book',
        label: 'كتاب',
        is_media: false,
        is_restricted: false,
        stream_url: null,
        file_path: null,
        duration_ms: null,
    },
    content: null,
    html_content: '<p>text</p>',
    is_full_view: false,
    active_child_id: 'node-1',
    active_slug: 'one',
    hierarchy: [node('node-1', { slug: 'one', title: 'One' }), node('node-2', { slug: 'two', title: 'Two' })],
    reading_position: null,
    siblings_content: [],
    event_recordings: [],
    title: 'Book One',
    ...overrides,
});

const loadReaderStore = async () => {
    const readerStore = await import('../readerStore');

    return {
        ...readerStore,
        store: readerStore.useReaderStore(),
    };
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    localStorage.clear();
    routerVisit.mockReset();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
});

afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('readerStore initialization and navigation', () => {
    it('initializes the store with defaults and resolves the current node', async () => {
        const { store } = await loadReaderStore();

        expect(store.entity).toBeNull();
        expect(store.type).toBeNull();
        expect(store.hierarchy).toEqual([]);
        expect(store.currentNode).toBeNull();
        expect(store.fontSize).toBe(18);
        expect(store.theme).toBe('light');
        expect(store.isFullscreen).toBe(false);
        expect(store.isTocOpen).toBe(true);
        expect(store.isSearchOpen).toBe(false);
        expect(store.isMediaVisible).toBe(true);
        expect(store.isLoading).toBe(false);
        expect(store.bookmarks).toEqual([]);

        const props = makeProps({ active_child_id: 'node-2', is_full_view: true });

        store.init(props);

        expect(store.entity).toEqual(props.entity);
        expect(store.type).toBe('book');
        expect(store.hierarchy).toEqual(props.hierarchy);
        expect(store.isFullView).toBe(true);
        expect(store.activeChildId).toBe('node-2');
        expect(store.currentNode).toEqual({ id: 'node-2', slug: 'two', title: 'Two' });
        expect(store.activeNodeIndex).toBe(1);
        expect(store.prevNode?.id).toBe('node-1');
        expect(store.nextNode).toBeNull();

        store.init(makeProps({ active_child_id: null }));
        expect(store.currentNode).toEqual({ id: 'node-1', slug: 'one', title: 'One' });
        expect(store.activeNodeIndex).toBe(-1);
        expect(store.prevNode).toBeNull();
        expect(store.nextNode).toBeNull();

        store.init(makeProps({ active_child_id: 'node-1' }));
        expect(store.activeNodeIndex).toBe(0);
        expect(store.prevNode).toBeNull();
        expect(store.nextNode?.id).toBe('node-2');

        store.init(makeProps({ active_child_id: 'missing' }));
        expect(store.currentNode).toBeNull();
        expect(store.activeNodeIndex).toBe(-1);
        expect(store.prevNode).toBeNull();
        expect(store.nextNode).toBeNull();
    });

    it('uses search results as the active list only while search is open with results', async () => {
        const { store } = await loadReaderStore();

        store.init(makeProps());
        store.setSearchResults([
            { id: 'result-1', slug: 'r1', title: 'Result', snippet: 'snippet', timestamp: null, page: null },
        ]);

        expect(store.activeList).toHaveLength(2);

        store.toggleSearch();
        expect(store.isSearchOpen).toBe(true);
        expect(store.isTocOpen).toBe(false);
        expect(store.activeList).toHaveLength(1);
        expect(store.activeList[0]?.id).toBe('result-1');

        store.setSearchResults([]);
        expect(store.activeList).toHaveLength(2);
    });

    it('navigates to a reader child URL with preserved state and tracks loading', async () => {
        const { store } = await loadReaderStore();

        store.init(makeProps());
        store.navigate('node-2');

        expect(store.isLoading).toBe(true);
        expect(routerVisit).toHaveBeenCalledTimes(1);
        expect(routerVisit).toHaveBeenCalledWith('/reader/book/book-one/node-2', {
            preserveState: true,
            onFinish: expect.any(Function),
        });

        const options = routerVisit.mock.calls[0]?.[1] as { onFinish?: () => void };
        options.onFinish?.();
        expect(store.isLoading).toBe(false);

        store.navigate();
        expect(routerVisit).toHaveBeenLastCalledWith('/reader/book/book-one', {
            preserveState: true,
            onFinish: expect.any(Function),
        });
    });

    it('encodes the reader URL segments and ignores navigation without an entity', async () => {
        const { store } = await loadReaderStore();

        store.init(
            makeProps({
                type: 'manuscript',
                entity: { ...makeProps().entity, slug: 'book one/1' },
            }),
        );
        store.navigate('node 2');

        expect(routerVisit).toHaveBeenCalledWith('/reader/manuscript/book%20one%2F1/node%202', {
            preserveState: true,
            onFinish: expect.any(Function),
        });

        const encodedOptions = routerVisit.mock.calls[0]?.[1] as { onFinish?: () => void };

        encodedOptions.onFinish?.();
        expect(store.isLoading).toBe(false);

        store.entity = null;
        store.type = null;
        store.navigate('node-3');

        expect(routerVisit).toHaveBeenCalledTimes(1);
        expect(store.isLoading).toBe(false);
    });
});

describe('readerStore persisted settings and panels', () => {
    it('clamps font size between 12 and 32 and persists it', async () => {
        const { store } = await loadReaderStore();

        store.setFontSize(40);
        expect(store.fontSize).toBe(32);
        expect(localStorage.getItem('reader_font_size')).toBe('32');

        store.setFontSize(4);
        expect(store.fontSize).toBe(12);
        expect(localStorage.getItem('reader_font_size')).toBe('12');

        store.setFontSize(20);
        expect(store.fontSize).toBe(20);
        expect(localStorage.getItem('reader_font_size')).toBe('20');
    });

    it('restores the stored font size and ignores invalid stored values', async () => {
        localStorage.setItem('reader_font_size', '24');
        expect((await loadReaderStore()).store.fontSize).toBe(24);

        vi.resetModules();
        localStorage.setItem('reader_font_size', 'not-a-number');
        expect((await loadReaderStore()).store.fontSize).toBe(18);
    });

    it('sets the theme and persists it for the next store instance', async () => {
        const { store } = await loadReaderStore();

        expect(store.theme).toBe('light');
        store.setTheme('dark');
        expect(store.theme).toBe('dark');
        expect(localStorage.getItem('reader_theme')).toBe('dark');

        vi.resetModules();
        expect((await loadReaderStore()).store.theme).toBe('dark');
    });

    it('keeps TOC and search panels mutually exclusive', async () => {
        const { store } = await loadReaderStore();

        expect(store.isTocOpen).toBe(true);
        expect(store.isSearchOpen).toBe(false);

        store.toggleSearch();
        expect(store.isSearchOpen).toBe(true);
        expect(store.isTocOpen).toBe(false);

        store.toggleToc();
        expect(store.isTocOpen).toBe(true);
        expect(store.isSearchOpen).toBe(false);

        store.toggleSearch();
        expect(store.isSearchOpen).toBe(true);
        expect(store.isTocOpen).toBe(false);

        store.toggleSearch();
        expect(store.isSearchOpen).toBe(false);
        expect(store.isTocOpen).toBe(false);

        store.toggleToc();
        expect(store.isTocOpen).toBe(true);
        store.toggleToc();
        expect(store.isTocOpen).toBe(false);
    });

    it('toggles media visibility and fullscreen state', async () => {
        const { store } = await loadReaderStore();

        expect(store.isMediaVisible).toBe(true);
        store.toggleMedia();
        expect(store.isMediaVisible).toBe(false);
        store.toggleMedia();
        expect(store.isMediaVisible).toBe(true);

        expect(store.isFullscreen).toBe(false);
        store.toggleFullscreen();
        expect(store.isFullscreen).toBe(true);
        store.toggleFullscreen();
        expect(store.isFullscreen).toBe(false);
    });

    it('toggles unique bookmarks and persists them', async () => {
        const { store } = await loadReaderStore();

        store.toggleBookmark('introduction');
        expect(store.bookmarks).toEqual(['introduction']);
        expect(localStorage.getItem('reader_bookmarks')).toBe('["introduction"]');

        store.toggleBookmark('chapter-1');
        expect(store.bookmarks).toEqual(['introduction', 'chapter-1']);
        expect(localStorage.getItem('reader_bookmarks')).toBe('["introduction","chapter-1"]');

        store.toggleBookmark('introduction');
        expect(store.bookmarks).toEqual(['chapter-1']);
        expect(localStorage.getItem('reader_bookmarks')).toBe('["chapter-1"]');
    });
});

describe('readerStore persisted bookmarks', () => {
    it('discards malformed JSON and non-array payloads', async () => {
        const { parseStoredBookmarks } = await loadReaderStore();

        expect(parseStoredBookmarks('{not-json')).toEqual([]);
        expect(parseStoredBookmarks('{"a":1}')).toEqual([]);
        expect(parseStoredBookmarks('"text"')).toEqual([]);
        expect(parseStoredBookmarks(null)).toEqual([]);
        expect(parseStoredBookmarks(undefined)).toEqual([]);
        expect(parseStoredBookmarks('')).toEqual([]);
    });

    it('keeps only unique non-empty strings from stored arrays', async () => {
        const { parseStoredBookmarks } = await loadReaderStore();

        expect(parseStoredBookmarks('["a", 2, "", "a", null, "b"]')).toEqual(['a', 'b']);
        expect(parseStoredBookmarks('["introduction","chapter-1"]')).toEqual(['introduction', 'chapter-1']);
    });

    it('initializes bookmarks from localStorage without throwing on bad data', async () => {
        localStorage.setItem('reader_bookmarks', '{not-json');
        const invalid = await loadReaderStore();
        expect(invalid.store.bookmarks).toEqual([]);

        vi.resetModules();
        localStorage.setItem('reader_bookmarks', '["intro", 4, "", "intro"]');
        const valid = await loadReaderStore();
        expect(valid.store.bookmarks).toEqual(['intro']);
    });
});

describe('readerStore reading position', () => {
    it('saves the entity type, node slug, rounded offset and timestamp via the API', async () => {
        fetchMock.mockResolvedValue(jsonResponse({ message: 'تم حفظ موضع القراءة' }));
        const { store } = await loadReaderStore();

        store.init(makeProps());
        await store.savePosition('node-1', 123.6);

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/reader/position',
            expect.objectContaining({
                method: 'POST',
                credentials: 'same-origin',
                headers: expect.objectContaining({
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                }),
                body: JSON.stringify({
                    entity_id: 'entity-1',
                    entity_type: 'book',
                    node_slug: 'node-1',
                    scroll_offset: 124,
                    timestamp: null,
                }),
            }),
        );
        expect(localStorage.length).toBe(0);

        await store.savePosition('node-2', -45.7, 30.5);
        const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as Record<string, unknown>;

        expect(secondBody).toMatchObject({
            node_slug: 'node-2',
            scroll_offset: 0,
            timestamp: 30.5,
        });

        await store.savePosition('', Number.NaN);
        const thirdBody = JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body)) as Record<string, unknown>;

        expect(thirdBody).toMatchObject({ node_slug: 'one', scroll_offset: 0 });
    });

    it('does nothing without an entity', async () => {
        const { store } = await loadReaderStore();

        await store.savePosition('node-1', 100);

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('logs request failures without throwing', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        fetchMock.mockResolvedValue(jsonResponse({ message: 'تعذر الحفظ' }, false, 500));
        const { store } = await loadReaderStore();

        store.init(makeProps());
        await expect(store.savePosition('node-1', 100)).resolves.toBeUndefined();

        expect(errorSpy).toHaveBeenCalledWith('Failed to save reading position:', expect.any(Error));
    });
});
