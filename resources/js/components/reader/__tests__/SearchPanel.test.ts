// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@inertiajs/vue3', () => ({
    router: {
        visit: vi.fn(),
        reload: vi.fn(),
    },
}));

import { useReaderStore, type ReaderSearchResult } from '../../../composables/readerStore';
import SearchPanel from '../SearchPanel.vue';

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((next) => {
        resolve = next;
    });

    return { promise, resolve };
}

const makeResult = (overrides: Partial<ReaderSearchResult> = {}): ReaderSearchResult => ({
    id: 'r1',
    slug: 'node-1',
    title: 'Result One',
    snippet: 'First snippet',
    timestamp: null,
    page: null,
    ...overrides,
});

const wrappers: VueWrapper[] = [];
let fetchMock: ReturnType<typeof vi.fn>;

const mountPanel = () => {
    const wrapper = mount(SearchPanel);
    wrappers.push(wrapper);

    return wrapper;
};

const settle = async () => {
    await vi.advanceTimersByTimeAsync(0);
    await nextTick();
};

beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const store = useReaderStore();

    store.type = 'book';
    store.entity = {
        id: 'book-1',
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
    };
    store.activeChildId = null;
    store.searchResults = [];
    store.theme = 'light';
    document.documentElement.className = '';
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.className = '';
    document.body.innerHTML = '';
});

describe('Reader SearchPanel', () => {
    it('debounces requests for 500ms and renders highlighted, safe results', async () => {
        const store = useReaderStore();
        const results = [
            makeResult({
                id: 'r1',
                title: 'Result One',
                snippet: '<b>match</b> inside',
                timestamp: 65,
                page: 2,
            }),
            makeResult({ id: 'r2', title: 'Result Two', snippet: 'other text' }),
        ];
        fetchMock.mockResolvedValueOnce(jsonResponse({ results }));
        const wrapper = mountPanel();
        const input = wrapper.find('input');

        expect(wrapper.text()).toContain('ابدأ البحث في محتوى الكتاب');

        await input.setValue('match');

        expect(fetchMock).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(400);
        expect(fetchMock).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(100);
        await settle();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(
            '/reader/book/book-one/search?q=match',
            expect.objectContaining({ method: 'GET', credentials: 'same-origin' }),
        );
        expect(store.searchResults).toEqual(results);
        expect(wrapper.text()).toContain('Result One');
        expect(wrapper.text()).toContain('Result Two');
        expect(wrapper.text()).toContain('1:05');
        expect(wrapper.text()).toContain('صفحة 2');
        expect(wrapper.text()).toContain('تم العثور على 2 نتيجة');

        const snippetHtml = wrapper.find('#search-result-r1 p').html();

        expect(snippetHtml).toContain('&lt;b&gt;');
        expect(snippetHtml).not.toContain('<b>');
        expect(snippetHtml).toContain('<mark');

        store.activeChildId = 'r1';
        await nextTick();
        expect(wrapper.find('#search-result-r1').classes()).toContain('bg-blue-500');
    });

    it('resets the debounce timer on every query change and encodes the query', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ results: [] }));
        const wrapper = mountPanel();
        const input = wrapper.find('input');

        await input.setValue('first');
        await vi.advanceTimersByTimeAsync(300);

        await input.setValue('a b');
        await vi.advanceTimersByTimeAsync(300);
        expect(fetchMock).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(200);
        await settle();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0]?.[0]).toBe('/reader/book/book-one/search?q=a%20b');
    });

    it('ignores an older response that arrives after a newer one', async () => {
        const first = deferred<Response>();
        const second = deferred<Response>();
        fetchMock.mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
        const wrapper = mountPanel();
        const input = wrapper.find('input');

        await input.setValue('first');
        await vi.advanceTimersByTimeAsync(500);
        await settle();
        expect(fetchMock).toHaveBeenCalledTimes(1);

        await input.setValue('second');
        await vi.advanceTimersByTimeAsync(500);
        await settle();
        expect(fetchMock).toHaveBeenCalledTimes(2);

        second.resolve(
            jsonResponse({ results: [makeResult({ id: '2', title: 'النتيجة الثانية', snippet: 'الثانية' })] }),
        );
        await settle();

        expect(wrapper.text()).toContain('النتيجة الثانية');
        expect(wrapper.text()).not.toContain('النتيجة الأولى');

        first.resolve(jsonResponse({ results: [makeResult({ id: '1', title: 'النتيجة الأولى', snippet: 'الأولى' })] }));
        await settle();

        expect(wrapper.text()).toContain('النتيجة الثانية');
        expect(wrapper.text()).not.toContain('النتيجة الأولى');
        expect(useReaderStore().searchResults.map((result) => result.id)).toEqual(['2']);
    });

    it('clears results without a request when the query is empty', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ results: [makeResult({ title: 'Found' })] }));
        const wrapper = mountPanel();
        const input = wrapper.find('input');

        await input.setValue('   ');
        await vi.advanceTimersByTimeAsync(500);
        await settle();
        expect(fetchMock).not.toHaveBeenCalled();
        expect(wrapper.text()).toContain('ابدأ البحث في محتوى الكتاب');

        await input.setValue('found');
        await vi.advanceTimersByTimeAsync(500);
        await settle();
        expect(wrapper.text()).toContain('Found');

        await input.setValue('');
        await vi.advanceTimersByTimeAsync(500);
        await settle();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).not.toContain('Found');
        expect(useReaderStore().searchResults).toEqual([]);
    });

    it('shows loading and empty-result states', async () => {
        const pending = deferred<Response>();
        fetchMock.mockImplementationOnce(() => pending.promise);
        const wrapper = mountPanel();
        const input = wrapper.find('input');

        await input.setValue('missing');
        await vi.advanceTimersByTimeAsync(500);
        await settle();

        expect(wrapper.find('svg.animate-spin').exists()).toBe(true);

        pending.resolve(jsonResponse({ results: [] }));
        await settle();

        expect(wrapper.find('svg.animate-spin').exists()).toBe(false);
        expect(wrapper.text()).toContain('لم يتم العثور على نتائج لـ "missing"');
        expect(useReaderStore().searchResults).toEqual([]);
    });

    it('clears results and logs when the search request fails', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        fetchMock.mockResolvedValueOnce(jsonResponse({ message: 'boom' }, false, 500));
        const wrapper = mountPanel();

        await wrapper.find('input').setValue('broken');
        await vi.advanceTimersByTimeAsync(500);
        await settle();

        expect(errorSpy).toHaveBeenCalledWith('Search failed:', expect.any(Error));
        expect(wrapper.text()).toContain('لم يتم العثور على نتائج لـ "broken"');
        expect(useReaderStore().searchResults).toEqual([]);
    });

    it('emits close and the selected result', async () => {
        const result = makeResult({ title: 'Selected' });
        fetchMock.mockResolvedValueOnce(jsonResponse({ results: [result] }));
        const wrapper = mountPanel();

        await wrapper.find('input').setValue('selected');
        await vi.advanceTimersByTimeAsync(500);
        await settle();

        await wrapper.find('#search-result-r1').trigger('click');
        expect(wrapper.emitted('select')?.[0]).toEqual([result]);

        await wrapper.find('[aria-label="إغلاق البحث"]').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(1);
    });

    it('cancels a pending debounced search on unmount', async () => {
        const wrapper = mountPanel();

        await wrapper.find('input').setValue('later');
        wrapper.unmount();
        wrappers.pop();

        await vi.advanceTimersByTimeAsync(500);

        expect(fetchMock).not.toHaveBeenCalled();
    });
});
