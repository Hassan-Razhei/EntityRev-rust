import { router, usePage } from '@inertiajs/vue3';
import { computed, getCurrentScope, onScopeDispose, type ComputedRef } from 'vue';

// ─── Table query string ─────────────────────────────────────────────────────
// Every cockpit list keeps its state in the query string (page, per_page,
// search, status, sort, direction, category). These helpers read the current
// Inertia URL, merge caller overrides into it and navigate in place.

/** Overrides applied on top of the current query string; `null`/`''` removes a key. */
export type TableQueryOverrides = Record<string, string | number | null>;

export interface TableQuery {
    /** The current Inertia URL: path, query string and hash. */
    currentUrl: ComputedRef<string>;
    /** Merge overrides into the current URL without navigating. */
    buildTableUrl: (overrides: TableQueryOverrides) => string;
    /** Merge overrides into the current URL and perform an Inertia visit. */
    navigate: (overrides: TableQueryOverrides) => void;
}

/** Split a URL into its path, query string (without `?`) and hash (with `#`). */
function splitUrl(url: string): { path: string; query: string; hash: string } {
    const hashIndex = url.indexOf('#');
    const hash = hashIndex >= 0 ? url.slice(hashIndex) : '';
    const pathAndQuery = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
    const queryIndex = pathAndQuery.indexOf('?');

    return {
        path: queryIndex >= 0 ? pathAndQuery.slice(0, queryIndex) : pathAndQuery,
        query: queryIndex >= 0 ? pathAndQuery.slice(queryIndex + 1) : '',
        hash,
    };
}

/**
 * Read the current Inertia URL and navigate it as a table query string.
 *
 * `buildTableUrl` keeps the path, the hash and every untouched parameter, so
 * filter changes never lose the cockpit view or the pagination of other keys.
 */
function withCurrentLocationHash(pageUrl: string): string {
    if (typeof window === 'undefined' || !window.location.hash) return pageUrl;

    const hashIndex = pageUrl.indexOf('#');
    const withoutHash = hashIndex >= 0 ? pageUrl.slice(0, hashIndex) : pageUrl;

    return `${withoutHash}${window.location.hash}`;
}

export function useTableQuery(): TableQuery {
    const page = usePage();
    const currentUrl = computed(() => withCurrentLocationHash(page.url));

    function buildTableUrl(overrides: TableQueryOverrides): string {
        const { path, query, hash } = splitUrl(currentUrl.value);
        const params = new URLSearchParams(query);

        for (const [key, value] of Object.entries(overrides)) {
            if (value === null || value === '') params.delete(key);
            else params.set(key, String(value));
        }

        // Changing a filter invalidates the current page: reset to the first
        // page unless the caller passed `page` explicitly (keep it, change it
        // or drop it with `page: null`).
        const filterChanged = Object.keys(overrides).some((key) => key !== 'page');
        if (filterChanged && !('page' in overrides)) params.set('page', '1');

        const queryString = params.toString();

        return `${path}${queryString ? `?${queryString}` : ''}${hash}`;
    }

    function navigate(overrides: TableQueryOverrides): void {
        router.get(buildTableUrl(overrides), {}, { preserveState: true, preserveScroll: true, replace: true });
    }

    return { currentUrl, buildTableUrl, navigate };
}

// ─── Debouncing ────────────────────────────────────────────────────────────

export interface DebouncedCallback<Args extends unknown[]> {
    (...args: Args): void;
    /** Drop the pending call, if any. */
    cancel: () => void;
    /** Run the pending call now, if any. */
    flush: () => void;
}

/**
 * Delay calls until `delay` ms have passed without a new one.
 *
 * The pending call is cancelled automatically when the owning scope (usually a
 * component) is disposed.
 */
export function useDebouncedCallback<Args extends unknown[]>(
    callback: (...args: Args) => void,
    delay = 300,
): DebouncedCallback<Args> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let pendingArgs: Args | null = null;

    const cancel = (): void => {
        if (timer !== null) clearTimeout(timer);
        timer = null;
        pendingArgs = null;
    };

    const flush = (): void => {
        if (timer === null || pendingArgs === null) return;

        clearTimeout(timer);
        timer = null;
        const args = pendingArgs;
        pendingArgs = null;
        callback(...args);
    };

    const debounced = Object.assign(
        (...args: Args): void => {
            pendingArgs = args;
            if (timer !== null) clearTimeout(timer);
            timer = setTimeout(() => {
                timer = null;
                const nextArgs = pendingArgs;
                pendingArgs = null;
                if (nextArgs) callback(...nextArgs);
            }, delay);
        },
        { cancel, flush },
    );

    if (getCurrentScope()) onScopeDispose(cancel);

    return debounced;
}
