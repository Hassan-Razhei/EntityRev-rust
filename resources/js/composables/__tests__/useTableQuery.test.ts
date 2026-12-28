// @vitest-environment happy-dom
import { effectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    page: { url: '/admin' },
}));

vi.mock('@inertiajs/vue3', () => ({
    router: { get: mocks.get },
    usePage: () => mocks.page,
}));

import { useDebouncedCallback, useTableQuery } from '../useTableQuery';

const parseUrl = (url: string) => {
    const parsed = new URL(url, 'http://localhost');

    return {
        path: parsed.pathname,
        hash: parsed.hash,
        params: Object.fromEntries(parsed.searchParams.entries()),
    };
};

beforeEach(() => {
    mocks.get.mockReset();
    mocks.page = { url: '/admin/books?page=2&per_page=25&status=active#books' };
});

afterEach(() => {
    vi.useRealTimers();
});

describe('useTableQuery', () => {
    it('merges overrides, keeps untouched params and resets the page on filter changes', () => {
        const { buildTableUrl } = useTableQuery();
        const result = parseUrl(buildTableUrl({ search: 'hello' }));

        expect(result.path).toBe('/admin/books');
        expect(result.hash).toBe('#books');
        expect(result.params).toEqual({
            page: '1',
            per_page: '25',
            status: 'active',
            search: 'hello',
        });
    });

    it('removes null and empty keys and stringifies numbers', () => {
        const { buildTableUrl } = useTableQuery();
        const removed = parseUrl(buildTableUrl({ status: null, page: null }));

        expect(removed.params).toEqual({ per_page: '25' });

        const numeric = parseUrl(buildTableUrl({ per_page: 50 }));
        expect(numeric.params.per_page).toBe('50');
        expect(numeric.params.page).toBe('1');
    });

    it('keeps an explicit page value or removes it without resetting', () => {
        const { buildTableUrl } = useTableQuery();

        expect(parseUrl(buildTableUrl({ page: 4 })).params.page).toBe('4');
        expect(parseUrl(buildTableUrl({ search: 'x', page: 4 })).params.page).toBe('4');
        expect(parseUrl(buildTableUrl({ search: 'x', page: null })).params).toEqual({
            per_page: '25',
            status: 'active',
            search: 'x',
        });
        expect(parseUrl(buildTableUrl({ page: '' })).params).toEqual({
            per_page: '25',
            status: 'active',
        });
    });

    it('preserves the hash and paths without an existing query string', () => {
        mocks.page = { url: '/admin#stats' };
        const { buildTableUrl } = useTableQuery();
        const result = parseUrl(buildTableUrl({ search: 'book' }));

        expect(result.path).toBe('/admin');
        expect(result.hash).toBe('#stats');
        expect(result.params).toEqual({ search: 'book', page: '1' });
    });

    it('navigates with in-place Inertia options', () => {
        const { navigate } = useTableQuery();

        navigate({ status: 'draft' });

        expect(mocks.get).toHaveBeenCalledTimes(1);
        expect(mocks.get).toHaveBeenCalledWith(
            '/admin/books?page=1&per_page=25&status=draft#books',
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
    });

    it('keeps the current browser hash when the page url lags behind', () => {
        window.history.replaceState(null, '', '/superadmin/dashboard?page=1#collections');
        mocks.page = { url: '/superadmin/dashboard?page=1#books' };

        const result = parseUrl(useTableQuery().buildTableUrl({ search: 'x' }));

        expect(result.path).toBe('/superadmin/dashboard');
        expect(result.hash).toBe('#collections');
        expect(result.params).toEqual({ page: '1', search: 'x' });

        window.history.replaceState(null, '', '/');
    });
});

describe('useDebouncedCallback', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    it('coalesces calls and runs only the latest arguments after the delay', () => {
        const callback = vi.fn();
        const debounced = useDebouncedCallback(callback, 300);

        debounced('first');
        vi.advanceTimersByTime(299);
        expect(callback).not.toHaveBeenCalled();

        debounced('second');
        vi.advanceTimersByTime(299);
        expect(callback).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith('second');
    });

    it('flushes a pending call immediately and is a no-op when nothing is pending', () => {
        const callback = vi.fn();
        const debounced = useDebouncedCallback(callback, 300);

        debounced('value');
        debounced.flush();
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith('value');

        vi.advanceTimersByTime(300);
        expect(callback).toHaveBeenCalledTimes(1);

        debounced.flush();
        expect(callback).toHaveBeenCalledTimes(1);
    });

    it('cancels a pending call', () => {
        const callback = vi.fn();
        const debounced = useDebouncedCallback(callback, 300);

        debounced('value');
        debounced.cancel();
        vi.advanceTimersByTime(600);
        debounced.flush();

        expect(callback).not.toHaveBeenCalled();
    });

    it('cancels the pending call when its owner scope is disposed', () => {
        const callback = vi.fn();
        const scope = effectScope();
        const debounced = scope.run(() => useDebouncedCallback(callback, 300))!;

        debounced('value');
        scope.stop();
        vi.advanceTimersByTime(600);

        expect(callback).not.toHaveBeenCalled();
    });
});
