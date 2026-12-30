// ─── Manuscript store ─────────────────────────────────────────────────────
// Pinia-free port of the reference ManuscriptStore: the data and view state
// the Manuscripter viewer consumes.

import { computed, ref } from 'vue';

import { createStore } from './store';

export interface ManuscriptPageData {
    id?: string;
    _id?: string;
    slug?: string;
    title?: string;
    order?: number;
    page_number?: number | null;
    folio_number?: number | null;
    image_url?: string;
    metadata?: { image_url?: string; [key: string]: unknown };
    [key: string]: unknown;
}

export interface ManuscriptVersionData {
    id: string;
    catalog_number?: string;
    work_code?: string;
    copy_symbol?: string | null;
    original_title?: string | null;
    title?: string;
    children?: ManuscriptPageData[];
    file_path?: string;
    cover_path?: string;
    [key: string]: unknown;
}

export interface ManuscriptVersionEntry {
    id: string;
    name: string;
    manuscript: ManuscriptVersionData;
    pages: ManuscriptPageData[];
}

export type ManuscriptViewMode = 'list' | 'grid' | 'default';

function createManuscriptStore() {
    // Data
    const manuscript = ref<ManuscriptVersionData | null>(null);
    const siblings = ref<ManuscriptVersionData[]>([]);

    // Navigation State
    const shotNumber = ref(1);
    const versionShots = ref<Record<string, number>>({});
    const activeSlug = ref<string | null>(null);

    // View State
    const viewMode = ref<ManuscriptViewMode>('list');
    const isCompareMode = ref(false);
    const selectedVersionIds = ref<string[]>([]);
    const panelWidths = ref<number[]>([]);

    // Viewer State (Pan/Zoom)
    const zoomLevel = ref(1.0);
    const isPanning = ref(false);

    // Responsive
    const windowWidth = ref(1024);

    // Getters

    // Computed Versions List (Merges Main + Siblings)
    const allVersions = computed<ManuscriptVersionEntry[]>(() => {
        if (!manuscript.value) return [];

        const copyLabel = (version: ManuscriptVersionData): string => {
            const copySymbol = version.copy_symbol?.trim();
            if (copySymbol) return copySymbol;

            return version.original_title?.trim() || '';
        };

        const entries: ManuscriptVersionEntry[] = [
            {
                id: manuscript.value.id,
                name:
                    copyLabel(manuscript.value) ||
                    manuscript.value.catalog_number ||
                    manuscript.value.work_code ||
                    'الأصل',
                manuscript: manuscript.value,
                pages: manuscript.value.children || [],
            },
            ...(siblings.value || []).map((sibling) => ({
                id: sibling.id,
                name: copyLabel(sibling) || sibling.catalog_number || sibling.work_code || sibling.title || 'نسخة أخرى',
                manuscript: sibling,
                pages: sibling.children || [],
            })),
        ];

        const labelCounts = new Map<string, number>();

        for (const entry of entries) {
            labelCounts.set(entry.name, (labelCounts.get(entry.name) ?? 0) + 1);
        }

        const usedLabels = new Map<string, number>();

        return entries.map((entry) => {
            let name = entry.name;

            if ((labelCounts.get(name) ?? 0) > 1) {
                const title = entry.manuscript.title?.trim();

                if (title && title !== name) {
                    name = `${name} (${title})`;
                }
            }

            const seen = (usedLabels.get(name) ?? 0) + 1;

            usedLabels.set(name, seen);

            if (seen > 1) {
                name = `${name} #${seen}`;
            }

            return name === entry.name ? entry : { ...entry, name };
        });
    });

    // Filtered Versions for Display
    const displayedVersions = computed(() =>
        allVersions.value.filter((version) => selectedVersionIds.value.includes(version.id)),
    );

    // Max pages across selected versions
    const totalPages = computed(() => {
        if (displayedVersions.value.length === 0) return 0;

        return Math.max(...displayedVersions.value.map((version) => version.pages.length));
    });

    // URL for the current shot of a specific version
    const getPageUrl = (shotIndex: number, version: ManuscriptVersionEntry | null | undefined): string => {
        if (!version || !version.pages || version.pages.length === 0) return '';
        const page = version.pages[shotIndex - 1];
        const rawUrl =
            page?.image_url ||
            page?.metadata?.image_url ||
            version.manuscript?.file_path ||
            version.manuscript?.cover_path ||
            '';
        if (!rawUrl) return '';
        if (
            rawUrl.startsWith('http://') ||
            rawUrl.startsWith('https://') ||
            rawUrl.startsWith('/') ||
            rawUrl.startsWith('blob:') ||
            rawUrl.startsWith('data:')
        ) {
            return rawUrl;
        }
        return '/stream/image/' + rawUrl;
    };

    const getVersionShot = (versionId: string): number => versionShots.value[versionId] || shotNumber.value;

    // Actions

    const reset = () => {
        // Data
        manuscript.value = null;
        siblings.value = [];

        // Navigation State
        shotNumber.value = 1;
        versionShots.value = {};
        activeSlug.value = null;

        // View State
        viewMode.value = 'list';
        isCompareMode.value = false;
        selectedVersionIds.value = [];
        panelWidths.value = [];

        // Viewer State (Pan/Zoom)
        zoomLevel.value = 1.0;
        isPanning.value = false;
        // windowWidth intentionally kept (responsive state, not per-entity)
    };

    const setResource = (
        nextManuscript: ManuscriptVersionData | null,
        nextSiblings: ManuscriptVersionData[] = [],
        initialChildId: string | null = null,
    ) => {
        // Never leak navigation/view state from a previous entity
        reset();

        manuscript.value = nextManuscript;
        siblings.value = nextSiblings;

        // Initialize selection (Default to Main)
        if (nextManuscript) {
            selectedVersionIds.value = [nextManuscript.id];
        }

        const pages = allVersions.value[0]?.pages || [];
        const pageIndex = initialChildId
            ? pages.findIndex((page) => (page._id || page.id) === initialChildId || page.slug === initialChildId)
            : -1;

        // Deep links carry a content-node UUID; legacy callers may still pass a slug.
        activeSlug.value = pageIndex !== -1 ? (pages[pageIndex]?.slug ?? initialChildId) : initialChildId;

        if (pageIndex !== -1) {
            shotNumber.value = pageIndex + 1;
        }
    };

    const setShot = (number: number) => {
        if (!Number.isFinite(number) || number < 1 || number > totalPages.value) return;
        shotNumber.value = number;
        // Sync all version shots to global shot number
        versionShots.value = {};
    };

    const maxPagesForVersion = (versionId: string): number => {
        const version = allVersions.value.find((entry) => entry.id === versionId);
        return version?.pages?.length || totalPages.value || 1;
    };

    const clampShotForVersion = (versionId: string, shot: number | string): number => {
        const parsed = Number(shot);
        if (!Number.isFinite(parsed)) return 1;
        const maxPages = maxPagesForVersion(versionId);
        return Math.min(Math.max(1, Math.trunc(parsed)), maxPages);
    };

    const ensureVersionShot = (versionId: string): void => {
        if (versionShots.value[versionId] === undefined) {
            versionShots.value[versionId] = clampShotForVersion(versionId, shotNumber.value);
        }
    };

    const MIN_ZOOM = 0.5;
    const MAX_ZOOM = 3;
    const ZOOM_STEP = 0.1;

    const setZoom = (value: number) => {
        if (!Number.isFinite(value)) return;

        const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
        zoomLevel.value = Math.round(clamped * 100) / 100;
    };

    const zoomIn = () => setZoom(zoomLevel.value + ZOOM_STEP);
    const zoomOut = () => setZoom(zoomLevel.value - ZOOM_STEP);
    const resetZoom = () => setZoom(1);

    const setVersionShot = (versionId: string, number: number | string) => {
        const version = allVersions.value.find((entry) => entry.id === versionId);
        const maxPages = version?.pages?.length || totalPages.value;
        const parsed = parseInt(String(number), 10);
        if (!isNaN(parsed) && parsed >= 1 && parsed <= maxPages) {
            versionShots.value[versionId] = parsed;
        }
    };

    const distributeWidths = () => {
        const count = displayedVersions.value.length;
        if (count > 0) {
            panelWidths.value = Array.from({ length: count }, () => 100 / count);
        }
    };

    // Toggle Version (Compare Mode Logic)
    const toggleVersionSelection = (versionId: string) => {
        if (!isCompareMode.value) {
            // Single Mode: Direct switch
            selectedVersionIds.value = [versionId];
        } else {
            // Compare Mode: Toggle
            const index = selectedVersionIds.value.indexOf(versionId);
            if (index === -1) {
                selectedVersionIds.value.push(versionId);
                ensureVersionShot(versionId);
            } else if (selectedVersionIds.value.length > 1) {
                // Prevent deselecting last one
                selectedVersionIds.value.splice(index, 1);
            }
        }

        // Reset widths distribution
        distributeWidths();
    };

    const setCompareMode = (value: boolean) => {
        if (!value) {
            const toKeep = selectedVersionIds.value[0] || manuscript.value?.id;
            isCompareMode.value = false;
            if (toKeep) {
                const keptShot = versionShots.value[toKeep];
                selectedVersionIds.value = [toKeep];
                shotNumber.value =
                    keptShot !== undefined
                        ? clampShotForVersion(toKeep, keptShot)
                        : clampShotForVersion(toKeep, shotNumber.value);
            } else {
                selectedVersionIds.value = [];
            }
            versionShots.value = {};
            return;
        }

        isCompareMode.value = true;
        // Automatically select first 2 versions if only 1 was selected
        if (selectedVersionIds.value.length <= 1 && allVersions.value.length > 1) {
            selectedVersionIds.value = allVersions.value.slice(0, 2).map((entry) => entry.id);
        }
        selectedVersionIds.value.forEach((id) => ensureVersionShot(id));
        // Automatically switch viewMode to 'list' so CompareView is immediately displayed
        viewMode.value = 'list';
        distributeWidths();
    };

    return createStore({
        // Data
        manuscript,
        siblings,

        // Navigation State
        shotNumber,
        versionShots,
        activeSlug,

        // View State
        viewMode,
        isCompareMode,
        selectedVersionIds,
        panelWidths,

        // Viewer State
        zoomLevel,
        isPanning,

        // Responsive
        windowWidth,

        // Getters
        allVersions,
        displayedVersions,
        totalPages,
        getPageUrl,
        getVersionShot,

        // Actions
        reset,
        setResource,
        setShot,
        maxPagesForVersion,
        clampShotForVersion,
        ensureVersionShot,
        setVersionShot,
        setZoom,
        zoomIn,
        zoomOut,
        resetZoom,
        toggleVersionSelection,
        distributeWidths,
        setCompareMode,
    });
}

export type ManuscriptStore = ReturnType<typeof createManuscriptStore>;

let manuscriptStore: ManuscriptStore | null = null;

/** The single manuscript store shared by the reader screens. */
export function useManuscriptStore(): ManuscriptStore {
    if (!manuscriptStore) {
        manuscriptStore = createManuscriptStore();
    }

    return manuscriptStore;
}
