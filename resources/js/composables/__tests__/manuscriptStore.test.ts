import { beforeEach, describe, expect, it } from 'vite-plus/test';

import { useManuscriptStore, type ManuscriptStore, type ManuscriptVersionData } from '../manuscriptStore';

const makeManuscript = (id: string, catalogNumber: string, pageSlugs: string[]): ManuscriptVersionData => ({
    id,
    catalog_number: catalogNumber,
    work_code: catalogNumber,
    children: pageSlugs.map((slug, index) => ({
        id: `${id}-page-${index + 1}`,
        slug,
        image_url: `${slug}.jpg`,
    })),
});

const ENTITY_A = makeManuscript('manuscript-a', 'A-1', ['a-page-1', 'a-page-2', 'a-page-3', 'a-page-4']);

const SIBLING_A = makeManuscript('sibling-a', 'A-2', ['sibling-page-1', 'sibling-page-2']);

const SIBLING_A_SECOND = makeManuscript('sibling-a-second', 'A-3', [
    'sibling-second-page-1',
    'sibling-second-page-2',
    'sibling-second-page-3',
]);

const EMPTY_SIBLING = makeManuscript('sibling-empty', 'A-4', []);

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

    it('keeps the copy symbol exposed on version data', () => {
        const main = makeManuscript('main', 'M-1', ['first']);
        main.copy_symbol = 'A';
        store.setResource(main, []);

        expect(store.displayedVersions[0]?.manuscript.copy_symbol).toBe('A');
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

    it('falls back to the cover path when the file path is absent', () => {
        const main = makeManuscript('main', 'M-1', ['first']);
        main.children![0]!.image_url = '';
        main.cover_path = 'covers/main.jpg';
        store.setResource(main, []);

        expect(store.getPageUrl(1, store.displayedVersions[0])).toBe('/stream/image/covers/main.jpg');
    });

    it('keeps data URLs unchanged while preserving other absolute and streamed forms', () => {
        const main = makeManuscript('main', 'M-1', ['one', 'two', 'three', 'four', 'five', 'six', 'seven']);
        main.children![0]!.image_url = 'data:image/png;base64,AAAA';
        main.children![1]!.image_url = 'http://example.test/two.jpg';
        main.children![2]!.image_url = 'https://example.test/three.jpg';
        main.children![3]!.image_url = '/media/four.jpg';
        main.children![4]!.image_url = 'blob:https://example.test/five';
        main.children![5]!.image_url = 'relative/path/six.jpg';
        main.children![6]!.image_url = '';
        main.children![6]!.metadata = { image_url: 'data:image/jpeg;base64,BBBB' };
        store.setResource(main, []);

        const version = store.displayedVersions[0];

        expect(store.getPageUrl(1, version)).toBe('data:image/png;base64,AAAA');
        expect(store.getPageUrl(2, version)).toBe('http://example.test/two.jpg');
        expect(store.getPageUrl(3, version)).toBe('https://example.test/three.jpg');
        expect(store.getPageUrl(4, version)).toBe('/media/four.jpg');
        expect(store.getPageUrl(5, version)).toBe('blob:https://example.test/five');
        expect(store.getPageUrl(6, version)).toBe('/stream/image/relative/path/six.jpg');
        expect(store.getPageUrl(7, version)).toBe('data:image/jpeg;base64,BBBB');
    });
});

describe('manuscriptStore version selection', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
    });

    it('replaces the selection in single mode and redistributes widths', () => {
        store.setResource(ENTITY_A, [SIBLING_A]);

        store.toggleVersionSelection(SIBLING_A.id);

        expect(store.selectedVersionIds).toEqual([SIBLING_A.id]);
        expect(store.displayedVersions.map((version) => version.id)).toEqual([SIBLING_A.id]);
        expect(store.panelWidths).toEqual([100]);
    });

    it('adds and removes versions in compare mode and redistributes widths', () => {
        store.setResource(ENTITY_A, [SIBLING_A, SIBLING_A_SECOND]);
        store.setCompareMode(true);

        expect(store.selectedVersionIds).toEqual([ENTITY_A.id, SIBLING_A.id]);
        expect(store.panelWidths).toEqual([50, 50]);

        store.toggleVersionSelection(SIBLING_A_SECOND.id);

        expect(store.selectedVersionIds).toEqual([ENTITY_A.id, SIBLING_A.id, SIBLING_A_SECOND.id]);
        expect(store.panelWidths).toEqual([100 / 3, 100 / 3, 100 / 3]);

        store.toggleVersionSelection(SIBLING_A.id);

        expect(store.selectedVersionIds).toEqual([ENTITY_A.id, SIBLING_A_SECOND.id]);
        expect(store.panelWidths).toEqual([50, 50]);
    });

    it('cannot deselect the last remaining version in compare mode', () => {
        store.setResource(ENTITY_A, [SIBLING_A]);
        store.setCompareMode(true);

        store.toggleVersionSelection(ENTITY_A.id);
        expect(store.selectedVersionIds).toEqual([SIBLING_A.id]);
        expect(store.panelWidths).toEqual([100]);

        store.toggleVersionSelection(SIBLING_A.id);
        expect(store.selectedVersionIds).toEqual([SIBLING_A.id]);
        expect(store.panelWidths).toEqual([100]);
    });

    it('keeps the only version selected in single-version compare mode', () => {
        store.setResource(ENTITY_B, []);
        store.setCompareMode(true);

        expect(store.selectedVersionIds).toEqual([ENTITY_B.id]);

        store.toggleVersionSelection(ENTITY_B.id);

        expect(store.selectedVersionIds).toEqual([ENTITY_B.id]);
        expect(store.panelWidths).toEqual([100]);
    });
});

describe('manuscriptStore compare mode', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
    });

    it('auto-selects the first two versions, forces list mode and distributes widths', () => {
        store.setResource(ENTITY_A, [SIBLING_A, SIBLING_A_SECOND]);
        store.viewMode = 'grid';

        store.setCompareMode(true);

        expect(store.isCompareMode).toBe(true);
        expect(store.selectedVersionIds).toEqual([ENTITY_A.id, SIBLING_A.id]);
        expect(store.displayedVersions).toHaveLength(2);
        expect(store.viewMode).toBe('list');
        expect(store.panelWidths).toEqual([50, 50]);
    });

    it('keeps the single version when compare mode has no sibling', () => {
        store.setResource(ENTITY_B, []);
        store.viewMode = 'default';

        store.setCompareMode(true);

        expect(store.isCompareMode).toBe(true);
        expect(store.selectedVersionIds).toEqual([ENTITY_B.id]);
        expect(store.viewMode).toBe('list');
        expect(store.panelWidths).toEqual([100]);
    });

    it('keeps only the first selected version when leaving compare mode', () => {
        store.setResource(ENTITY_A, [SIBLING_A, SIBLING_A_SECOND]);
        store.setCompareMode(true);
        store.toggleVersionSelection(SIBLING_A_SECOND.id);
        store.toggleVersionSelection(ENTITY_A.id);

        expect(store.selectedVersionIds).toEqual([SIBLING_A.id, SIBLING_A_SECOND.id]);

        store.setCompareMode(false);

        expect(store.isCompareMode).toBe(false);
        expect(store.selectedVersionIds).toEqual([SIBLING_A.id]);
    });

    it('falls back to the main manuscript when leaving compare mode without a selection', () => {
        store.setResource(ENTITY_A, [SIBLING_A]);
        store.selectedVersionIds = [];

        store.setCompareMode(false);

        expect(store.selectedVersionIds).toEqual([ENTITY_A.id]);
    });
});

describe('manuscriptStore compare mode shots', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
    });

    it('initializes a shot per selected version, preserving saved shots and clamping to each copy page count', () => {
        store.setResource(ENTITY_A, [SIBLING_A, SIBLING_A_SECOND]);
        store.setShot(4);
        store.versionShots = { [SIBLING_A_SECOND.id]: 1 };

        store.setCompareMode(true);

        expect(store.versionShots[ENTITY_A.id]).toBe(4);
        expect(store.versionShots[SIBLING_A.id]).toBe(2);
        expect(store.versionShots[SIBLING_A_SECOND.id]).toBe(1);
    });

    it('initializes a version shot when it is added later in compare mode', () => {
        store.setResource(ENTITY_A, [SIBLING_A, SIBLING_A_SECOND]);
        store.setShot(4);
        store.setCompareMode(true);
        store.toggleVersionSelection(SIBLING_A_SECOND.id);

        expect(store.versionShots[SIBLING_A_SECOND.id]).toBe(3);
    });

    it('restores the kept version shot when leaving compare mode and clears compare shots', () => {
        store.setResource(ENTITY_A, [SIBLING_A]);
        store.setShot(2);
        store.setCompareMode(true);
        store.setVersionShot(ENTITY_A.id, 1);
        store.setVersionShot(SIBLING_A.id, 2);

        store.toggleVersionSelection(ENTITY_A.id);
        expect(store.selectedVersionIds).toEqual([SIBLING_A.id]);

        store.setCompareMode(false);

        expect(store.isCompareMode).toBe(false);
        expect(store.selectedVersionIds).toEqual([SIBLING_A.id]);
        expect(store.shotNumber).toBe(2);
        expect(store.versionShots).toEqual({});
    });

    it('clamps the fallback shot to the kept version pages when leaving compare without a stored shot', () => {
        store.setResource(ENTITY_A, [SIBLING_A]);
        store.setShot(4);
        store.setCompareMode(true);
        store.selectedVersionIds = [SIBLING_A.id];
        store.versionShots = {};

        store.setCompareMode(false);

        expect(store.selectedVersionIds).toEqual([SIBLING_A.id]);
        expect(store.shotNumber).toBe(2);
    });
});

describe('manuscriptStore shots', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
    });

    it('sets valid shots and rejects out-of-range shots without clearing version shots', () => {
        store.setResource(ENTITY_A, [SIBLING_A]);
        store.shotNumber = 2;
        store.versionShots = { [ENTITY_A.id]: 3, [SIBLING_A.id]: 2 };

        store.setShot(0);
        store.setShot(5);

        expect(store.shotNumber).toBe(2);
        expect(store.versionShots).toEqual({ [ENTITY_A.id]: 3, [SIBLING_A.id]: 2 });

        store.setShot(3);

        expect(store.shotNumber).toBe(3);
        expect(store.versionShots).toEqual({});
    });

    it('parses version shots and enforces each version page count', () => {
        store.setResource(ENTITY_A, [SIBLING_A]);

        store.setVersionShot(ENTITY_A.id, '3');
        expect(store.versionShots[ENTITY_A.id]).toBe(3);

        store.setVersionShot(ENTITY_A.id, 2);
        expect(store.versionShots[ENTITY_A.id]).toBe(2);

        store.setVersionShot(SIBLING_A.id, '2');
        expect(store.versionShots[SIBLING_A.id]).toBe(2);

        store.setVersionShot(SIBLING_A.id, 3);
        expect(store.versionShots[SIBLING_A.id]).toBe(2);

        store.setVersionShot(ENTITY_A.id, 'not-a-number');
        store.setVersionShot(ENTITY_A.id, Number.NaN);
        store.setVersionShot(ENTITY_A.id, 0);
        store.setVersionShot(ENTITY_A.id, 5);

        expect(store.versionShots[ENTITY_A.id]).toBe(2);
    });

    it('falls back to totalPages for versions without pages and rejects out-of-range values', () => {
        store.setResource(ENTITY_A, [EMPTY_SIBLING]);
        expect(store.totalPages).toBe(4);

        store.setVersionShot(EMPTY_SIBLING.id, '3');
        expect(store.versionShots[EMPTY_SIBLING.id]).toBe(3);

        store.setVersionShot(EMPTY_SIBLING.id, 5);
        expect(store.versionShots[EMPTY_SIBLING.id]).toBe(3);
    });

    it('returns the version-specific shot or falls back to the global shot number', () => {
        store.setResource(ENTITY_A, [SIBLING_A]);
        store.setShot(2);

        expect(store.getVersionShot(ENTITY_A.id)).toBe(2);
        expect(store.getVersionShot(SIBLING_A.id)).toBe(2);

        store.setVersionShot(SIBLING_A.id, 1);

        expect(store.getVersionShot(SIBLING_A.id)).toBe(1);
        expect(store.getVersionShot(ENTITY_A.id)).toBe(2);

        store.setShot(3);

        expect(store.getVersionShot(SIBLING_A.id)).toBe(3);
    });
});

describe('manuscriptStore version labels', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
    });

    it('disambiguates copies that share a catalog number using their titles', () => {
        const main = { ...makeManuscript('main-copy', '1237', ['p1']), title: '1237-1' };
        const copyA = { ...makeManuscript('copy-a', '1237', ['p1']), title: '1237' };
        const copyB = { ...makeManuscript('copy-b', '1237', ['p1']), title: '1237-2' };

        store.setResource(main, [copyA, copyB]);

        expect(store.allVersions.map((version) => version.name)).toEqual(['1237 (1237-1)', '1237', '1237 (1237-2)']);
    });

    it('prefers copy_symbol for copy labels and falls back to original_title without changing order', () => {
        const main = {
            ...makeManuscript('main-copy', '1237', ['p1']),
            copy_symbol: '001',
            original_title: 'العنوان الأصلي',
        };
        const copyA = {
            ...makeManuscript('copy-a', '1237', ['p1']),
            copy_symbol: null,
            original_title: 'العنوان الأصلي',
        };
        const copyB = {
            ...makeManuscript('copy-b', '1237', ['p1']),
            copy_symbol: '   ',
            original_title: '   ',
        };

        store.setResource(main, [copyA, copyB]);

        expect(store.allVersions.map((version) => version.name)).toEqual(['001', 'العنوان الأصلي', '1237']);
    });
});

describe('manuscriptStore panel width distribution', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
    });

    it('distributes equal widths for one, two and three displayed versions', () => {
        store.setResource(ENTITY_A, [SIBLING_A, SIBLING_A_SECOND]);

        store.distributeWidths();
        expect(store.displayedVersions).toHaveLength(1);
        expect(store.panelWidths).toEqual([100]);

        store.setCompareMode(true);
        expect(store.displayedVersions).toHaveLength(2);
        expect(store.panelWidths).toEqual([50, 50]);

        store.toggleVersionSelection(SIBLING_A_SECOND.id);
        expect(store.displayedVersions).toHaveLength(3);
        expect(store.panelWidths).toEqual([100 / 3, 100 / 3, 100 / 3]);
    });
});
