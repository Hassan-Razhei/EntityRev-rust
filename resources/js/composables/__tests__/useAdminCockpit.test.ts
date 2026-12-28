// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
    metaOf,
    parseCockpitQuery,
    resolveViewKey,
    rowsOf,
    useAdminCockpit,
    type CockpitData,
    type PageMeta,
} from '../useAdminCockpit';

const PAGE_META: PageMeta = {
    total: 1,
    per_page: 25,
    current_page: 1,
    last_page: 1,
    from: 1,
    to: 1,
};

beforeEach(() => {
    localStorage.clear();
});

afterEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
});

describe('resolveViewKey', () => {
    it('resolves flat and grouped hashes and falls back for unknown views', () => {
        expect(resolveViewKey('#books')).toBe('books');
        expect(resolveViewKey('#library/manuscripts')).toBe('manuscripts');
        expect(resolveViewKey('#studio-books ')).toBe('studio-books');
        expect(resolveViewKey('')).toBe('stats');
        expect(resolveViewKey('#')).toBe('stats');
        expect(resolveViewKey('#unknown')).toBe('stats');
        expect(resolveViewKey('#library/')).toBe('stats');
    });

    it('never resolves prototype keys to catalog entries', () => {
        for (const hash of [
            '#constructor',
            '#toString',
            '#__proto__',
            '#hasOwnProperty',
            '#library/constructor',
            '#library/toString',
            '#library/__proto__',
        ]) {
            expect(resolveViewKey(hash), hash).toBe('stats');
        }
    });
});

describe('parseCockpitQuery', () => {
    it('parses every shared query parameter and trims the search', () => {
        const filters = parseCockpitQuery(
            '/dashboard?page=3&per_page=50&status=published&search=%20hello%20world%20&sort=title&direction=desc&category=cat-1#books',
        );

        expect(filters).toEqual({
            page: 3,
            per_page: 50,
            status: 'published',
            search: 'hello world',
            sort: 'title',
            direction: 'desc',
            category: 'cat-1',
        });
    });

    it('applies defaults and normalizes empty or invalid values', () => {
        expect(parseCockpitQuery('/dashboard')).toEqual({
            page: 1,
            per_page: 25,
            status: null,
            search: null,
            sort: null,
            direction: null,
            category: null,
        });

        expect(parseCockpitQuery('/dashboard?page=0&per_page=0&search=%20%20&direction=sideways')).toMatchObject({
            page: 1,
            per_page: 25,
            search: null,
            direction: null,
        });

        expect(parseCockpitQuery('/dashboard?page=-4&per_page=-5&search=')).toMatchObject({
            page: 1,
            per_page: 25,
            search: null,
        });

        expect(parseCockpitQuery('/dashboard?page=abc&per_page=abc&search=')).toMatchObject({
            page: 1,
            per_page: 25,
            search: null,
        });
    });

    it('clamps per_page to the backend page_size range', () => {
        expect(parseCockpitQuery('/dashboard?per_page=1').per_page).toBe(1);
        expect(parseCockpitQuery('/dashboard?per_page=100').per_page).toBe(100);
        expect(parseCockpitQuery('/dashboard?per_page=101').per_page).toBe(100);
        expect(parseCockpitQuery('/dashboard?per_page=500').per_page).toBe(100);
    });
});

describe('cockpit data helpers', () => {
    it('reads rows and metadata from pages, arrays and empty values', () => {
        const rows = [{ id: '1' }];

        expect(rowsOf({ data: rows, meta: PAGE_META })).toBe(rows);
        expect(rowsOf(rows)).toBe(rows);
        expect(rowsOf(null)).toEqual([]);
        expect(rowsOf(undefined)).toEqual([]);
        expect(rowsOf({ data: null } as never)).toEqual([]);

        expect(metaOf({ data: rows, meta: PAGE_META })).toBe(PAGE_META);
        expect(metaOf(rows)).toEqual({
            total: 1,
            per_page: 25,
            current_page: 1,
            last_page: 1,
            from: 1,
            to: 1,
        });
        expect(metaOf([])).toMatchObject({ total: 0, from: null, to: null });
        expect(metaOf(null)).toMatchObject({ total: 0, from: null, to: null });
    });

    it('returns data assets and defaults for missing or unexpected keys', () => {
        const data: CockpitData = {
            books: { data: [{ id: 'b1' } as never], meta: PAGE_META },
            studioBooks: [],
            studioManuscripts: { data: [{ id: 'm1' } as never], meta: PAGE_META },
            versions: [],
            collections: [{ id: 'c1' } as never],
            categories: [{ id: 'cat1' } as never],
        };
        const cockpit = useAdminCockpit(data);

        expect(cockpit.getLibraryAsset('books')).toBe(data.books);
        expect(cockpit.getLibraryAsset('manuscripts')).toBeNull();
        expect(cockpit.getPeopleAsset('authors')).toBeNull();
        expect(cockpit.getStudioItems('studio-books')).toEqual([]);
        expect(cockpit.getStudioItems('studio-manuscripts')).toEqual([{ id: 'm1' }]);
        expect(cockpit.getStudioItems('studio-audios')).toEqual([]);
        expect(cockpit.getStudioAsset('studio-manuscripts')).toBe(data.studioManuscripts);
        expect(cockpit.getStudioAsset('studio-books')).toBeNull();
        expect(cockpit.getTaxonomyItems('collections')).toEqual([{ id: 'c1' }]);
        expect(cockpit.getTaxonomyItems('series')).toEqual([]);
        expect(cockpit.getStudioItems('unexpected' as never)).toEqual([]);
        expect(cockpit.getTaxonomyItems('unexpected' as never)).toEqual([]);
        expect('getLibraryItems' in cockpit).toBe(false);
        expect('getPeopleItems' in cockpit).toBe(false);
    });

    it('loads views and manages navigation and accordion state', () => {
        const cockpit = useAdminCockpit();

        expect(cockpit.currentViewKey.value).toBe('stats');
        expect(cockpit.currentGroupTitle.value).toBe('النظام');

        window.history.replaceState({ keep: true }, '', '/superadmin/dashboard?page=2#stats');
        cockpit.loadView('books');
        expect(cockpit.currentViewKey.value).toBe('books');
        expect(cockpit.currentViewTitle.value).toBe('الكتب');
        expect(cockpit.currentGroupTitle.value).toBe('المكتبة');
        expect(window.location.hash).toBe('#books');
        expect(window.location.search).toBe('?page=2');
        expect(window.history.state).toEqual({ keep: true });

        cockpit.toggleGroup('library');
        expect(cockpit.collapsedGroups.value.library).toBe(true);
        expect(cockpit.allGroupsExpanded.value).toBe(false);
        cockpit.expandAllGroups();
        expect(cockpit.collapsedGroups.value).toEqual({});
        cockpit.collapseAllGroups();
        expect(cockpit.allGroupsCollapsed.value).toBe(true);

        cockpit.toggleMobileNav();
        expect(cockpit.isMobileNavOpen.value).toBe(true);
        cockpit.closeMobileNav();
        expect(cockpit.isMobileNavOpen.value).toBe(false);
    });
});
