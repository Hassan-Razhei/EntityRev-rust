import { beforeEach, describe, expect, it } from 'vite-plus/test';

import { useManuscriptStore, type ManuscriptStore, type ManuscriptVersionData } from '../manuscriptStore';

const makeManuscript = (id: string, catalogNumber: string, pageSlugs: string[]): ManuscriptVersionData => ({
    id,
    catalog_number: catalogNumber,
    code: catalogNumber,
    children: pageSlugs.map((slug, index) => ({
        id: `${id}-page-${index + 1}`,
        slug,
        image_url: `${slug}.jpg`,
    })),
});

const ENTITY_A = makeManuscript('manuscript-a', 'A-1', ['a-page-1', 'a-page-2', 'a-page-3', 'a-page-4']);

const SIBLING_A = makeManuscript('sibling-a', 'A-2', ['sibling-page-1', 'sibling-page-2']);

const ENTITY_B = makeManuscript('manuscript-b', 'B-1', ['b-page-1', 'b-page-2', 'b-page-3']);

const fillEntityAState = (store: ManuscriptStore): void => {
    store.setResource(ENTITY_A, [SIBLING_A]);
    store.setCompareMode(true);
    store.viewMode = 'grid';
    store.shotNumber = 4;
    store.versionShots = {
        [ENTITY_A.id]: 3,
        [SIBLING_A.id]: 2,
    };
    store.zoomLevel = 2.5;
    store.isPanning = true;
};

describe('manuscriptStore entity state', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
    });

    it('resets navigation and view state when switching manuscripts', () => {
        fillEntityAState(store);

        expect(store.selectedVersionIds).toEqual([ENTITY_A.id, SIBLING_A.id]);
        expect(store.isCompareMode).toBe(true);
        expect(store.panelWidths).toEqual([50, 50]);

        store.setResource(ENTITY_B, [], ENTITY_B.children?.[0]?.slug ?? null);

        expect(store.manuscript).toEqual(ENTITY_B);
        expect(store.siblings).toEqual([]);
        expect(store.shotNumber).toBe(1);
        expect(store.versionShots).toEqual({});
        expect(store.viewMode).toBe('list');
        expect(store.isCompareMode).toBe(false);
        expect(store.selectedVersionIds).toEqual([ENTITY_B.id]);
        expect(store.panelWidths).toEqual([]);
        expect(store.activeSlug).toBe(ENTITY_B.children?.[0]?.slug);
        expect(store.zoomLevel).toBe(1.0);
        expect(store.isPanning).toBe(false);
    });

    it('displays only the new manuscript after switching', () => {
        fillEntityAState(store);
        store.setResource(ENTITY_B, []);

        expect(store.displayedVersions).toHaveLength(1);
        expect(store.displayedVersions[0]?.id).toBe(ENTITY_B.id);
        expect(store.displayedVersions[0]?.manuscript).toEqual(ENTITY_B);
        expect(store.displayedVersions[0]?.pages).toEqual(ENTITY_B.children);
        expect(store.totalPages).toBe(ENTITY_B.children?.length);
    });

    it('reset clears all per-entity state but keeps windowWidth', () => {
        fillEntityAState(store);
        store.windowWidth = 1440;

        store.reset();

        expect(store.manuscript).toBeNull();
        expect(store.siblings).toEqual([]);
        expect(store.shotNumber).toBe(1);
        expect(store.versionShots).toEqual({});
        expect(store.activeSlug).toBeNull();
        expect(store.viewMode).toBe('list');
        expect(store.isCompareMode).toBe(false);
        expect(store.selectedVersionIds).toEqual([]);
        expect(store.panelWidths).toEqual([]);
        expect(store.zoomLevel).toBe(1.0);
        expect(store.isPanning).toBe(false);
        expect(store.windowWidth).toBe(1440);
    });

    it('keeps the first-load defaults when a manuscript is set', () => {
        store.setResource(ENTITY_B, []);

        expect(store.shotNumber).toBe(1);
        expect(store.versionShots).toEqual({});
        expect(store.activeSlug).toBeNull();
        expect(store.viewMode).toBe('list');
        expect(store.isCompareMode).toBe(false);
        expect(store.selectedVersionIds).toEqual([ENTITY_B.id]);
        expect(store.panelWidths).toEqual([]);
        expect(store.zoomLevel).toBe(1.0);
        expect(store.isPanning).toBe(false);
    });

    it('still jumps to the page matching the initial slug', () => {
        store.setResource(ENTITY_B, [], ENTITY_B.children?.[2]?.slug ?? null);

        expect(store.activeSlug).toBe(ENTITY_B.children?.[2]?.slug);
        expect(store.shotNumber).toBe(3);
    });

    it('jumps to the page matching the initial child id', () => {
        store.setResource(ENTITY_B, [], ENTITY_B.children?.[2]?.id ?? null);

        expect(store.activeSlug).toBe(ENTITY_B.children?.[2]?.slug);
        expect(store.shotNumber).toBe(3);
    });

    it('resolves page images and falls back to the manuscript file', () => {
        const main = makeManuscript('main', 'M-1', ['first']);
        main.children![0]!.image_url = 'https://example.test/first.jpg';
        main.file_path = 'manuscripts/main.pdf';
        store.setResource(main, []);

        expect(store.getPageUrl(1, store.displayedVersions[0])).toBe('https://example.test/first.jpg');
        expect(store.getPageUrl(2, store.displayedVersions[0])).toBe('/stream/image/manuscripts/main.pdf');
    });

    it('prefers metadata image URLs and streams relative paths', () => {
        const main = makeManuscript('main', 'M-1', ['first']);
        main.children![0]!.image_url = '';
        main.children![0]!.metadata = { image_url: 'manuscripts/main/first.jpg' };
        store.setResource(main, []);

        expect(store.getPageUrl(1, store.displayedVersions[0])).toBe('/stream/image/manuscripts/main/first.jpg');
    });
});
