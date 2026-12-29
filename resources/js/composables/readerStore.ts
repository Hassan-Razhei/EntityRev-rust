// ─── Reader store ─────────────────────────────────────────────────────────
// Pinia-free port of the reference reader store: the active node, the TOC
// and search panels, font size, theme, bookmarks and position persistence.

import { computed, ref } from 'vue';
import { router } from '@inertiajs/vue3';

import type { EventRecordingData } from './mediaContracts';
import { requestJson } from './studioApi';
import { createStore } from './store';

export interface ReaderHierarchyNode {
    id: string;
    parent_id: string | null;
    title: string;
    slug: string;
    node_type: string;
    order: number;
    depth: number;
    is_leaf: boolean;
    start_ms: number | null;
    end_ms: number | null;
}

export interface ReaderEntity {
    id: string;
    title: string;
    subtitle: string | null;
    copy_symbol: string | null;
    slug: string;
    entity_type: string;
    label: string;
    is_media: boolean;
    is_restricted: boolean;
    stream_url: string | null;
    file_path: string | null;
    duration_ms: number | null;
}

export interface ReaderSearchResult {
    id: string;
    slug: string;
    title: string;
    snippet: string;
    timestamp: number | null;
    page: number | null;
}

export interface ReaderPosition {
    scroll_offset: number;
    node_slug: string | null;
}

export interface ReaderSibling {
    id: string;
    slug: string;
    title: string;
    content: unknown;
    html_content: string;
    metadata: Record<string, unknown>;
}

export interface ReaderPageProps {
    type: string;
    entity: ReaderEntity;
    content: unknown;
    html_content: string;
    is_full_view: boolean;
    active_child_id: string | null;
    active_slug: string | null;
    hierarchy: ReaderHierarchyNode[];
    reading_position: ReaderPosition | null;
    siblings_content: ReaderSibling[];
    event_recordings: EventRecordingData[];
    title: string;
}

const FONT_SIZE_KEY = 'reader_font_size';
const THEME_KEY = 'reader_theme';
const BOOKMARKS_KEY = 'reader_bookmarks';

function storage(): Storage | null {
    return typeof localStorage === 'undefined' ? null : localStorage;
}

/**
 * Safely parse persisted reader bookmarks, discarding invalid JSON, non-array
 * payloads, non-string entries and duplicates.
 */
export function parseStoredBookmarks(raw: string | null | undefined): string[] {
    if (typeof localStorage === 'undefined' || !raw) {
        return [];
    }

    let parsed: unknown;

    try {
        parsed = JSON.parse(raw);
    } catch {
        return [];
    }

    if (!Array.isArray(parsed)) {
        return [];
    }

    const bookmarks: string[] = [];

    parsed.forEach((bookmark) => {
        if (typeof bookmark === 'string' && bookmark.length > 0 && !bookmarks.includes(bookmark)) {
            bookmarks.push(bookmark);
        }
    });

    return bookmarks;
}

function createReaderStore() {
    const currentNode = ref<{ id: string; slug: string; title: string } | null>(null);
    const entity = ref<ReaderEntity | null>(null);
    const type = ref<string | null>(null);
    const hierarchy = ref<ReaderHierarchyNode[]>([]);
    const searchResults = ref<ReaderSearchResult[]>([]);
    const fontSize = ref(parseInt(storage()?.getItem(FONT_SIZE_KEY) ?? '', 10) || 18);
    const theme = ref(storage()?.getItem(THEME_KEY) || 'light');
    const isFullscreen = ref(false);
    const isTocOpen = ref(true);
    const isSearchOpen = ref(false);
    const isFullView = ref(false);
    const activeChildId = ref<string | null>(null);
    const scrollProgress = ref(0);
    const bookmarks = ref<string[]>(parseStoredBookmarks(storage()?.getItem(BOOKMARKS_KEY)));
    const isLoading = ref(false);
    const isMediaVisible = ref(true);

    // Use search results while the search panel is open, otherwise the TOC.
    const activeList = computed(() =>
        isSearchOpen.value && searchResults.value.length > 0 ? searchResults.value : hierarchy.value,
    );
    const activeNodeIndex = computed(() =>
        activeChildId.value ? activeList.value.findIndex((node) => node.id === activeChildId.value) : -1,
    );
    const prevNode = computed(() => {
        const index = activeNodeIndex.value;
        return index > 0 ? activeList.value[index - 1] : null;
    });
    const nextNode = computed(() => {
        const index = activeNodeIndex.value;
        return index >= 0 && index < activeList.value.length - 1 ? activeList.value[index + 1] : null;
    });

    const init = (props: ReaderPageProps): void => {
        entity.value = props.entity;
        type.value = props.type;
        hierarchy.value = props.hierarchy ?? [];
        isFullView.value = props.is_full_view ?? false;
        activeChildId.value = props.active_child_id;

        const node = props.active_child_id
            ? hierarchy.value.find((entry) => entry.id === props.active_child_id)
            : hierarchy.value[0];

        currentNode.value = node ? { id: node.id, slug: node.slug, title: node.title } : null;
    };

    const navigate = (id: string | null = null): void => {
        if (!entity.value || !type.value) {
            return;
        }

        isLoading.value = true;

        const base = `/reader/${encodeURIComponent(type.value)}/${encodeURIComponent(entity.value.slug)}`;

        router.visit(id ? `${base}/${encodeURIComponent(id)}` : base, {
            preserveState: true,
            onFinish: () => {
                isLoading.value = false;
            },
        });
    };

    const setFontSize = (size: number): void => {
        fontSize.value = Math.min(Math.max(size, 12), 32);
        storage()?.setItem(FONT_SIZE_KEY, String(fontSize.value));
    };

    const setTheme = (next: string): void => {
        theme.value = next;
        storage()?.setItem(THEME_KEY, next);
    };

    const toggleMedia = (): void => {
        isMediaVisible.value = !isMediaVisible.value;
    };

    const toggleToc = (): void => {
        isTocOpen.value = !isTocOpen.value;
        if (isTocOpen.value) {
            isSearchOpen.value = false;
        }
    };

    const toggleSearch = (): void => {
        isSearchOpen.value = !isSearchOpen.value;
        if (isSearchOpen.value) {
            isTocOpen.value = false;
        }
    };

    const toggleFullscreen = (): void => {
        isFullscreen.value = !isFullscreen.value;
    };

    const savePosition = async (
        nodeSlug: string,
        scrollOffset: number,
        timestamp: number | null = null,
    ): Promise<void> => {
        if (!entity.value) {
            return;
        }

        try {
            await requestJson('/api/reader/position', {
                method: 'POST',
                body: {
                    entity_id: entity.value.id,
                    entity_type: type.value,
                    node_slug: nodeSlug || currentNode.value?.slug || '',
                    scroll_offset: Math.max(0, Math.round(Number(scrollOffset) || 0)),
                    timestamp,
                },
            });
        } catch (error) {
            console.error('Failed to save reading position:', error);
        }
    };

    const setSearchResults = (results: ReaderSearchResult[]): void => {
        searchResults.value = results;
    };

    const toggleBookmark = (slug: string): void => {
        const index = bookmarks.value.indexOf(slug);

        if (index === -1) {
            bookmarks.value.push(slug);
        } else {
            bookmarks.value.splice(index, 1);
        }

        storage()?.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks.value));
    };

    return createStore({
        // State
        currentNode,
        entity,
        type,
        hierarchy,
        searchResults,
        fontSize,
        theme,
        isFullscreen,
        isTocOpen,
        isSearchOpen,
        isFullView,
        activeChildId,
        scrollProgress,
        bookmarks,
        isLoading,
        isMediaVisible,

        // Computed
        activeList,
        activeNodeIndex,
        prevNode,
        nextNode,

        // Actions
        init,
        navigate,
        setFontSize,
        setTheme,
        toggleMedia,
        toggleToc,
        toggleSearch,
        toggleFullscreen,
        savePosition,
        setSearchResults,
        toggleBookmark,
    });
}

export type ReaderStore = ReturnType<typeof createReaderStore>;

let readerStore: ReaderStore | null = null;

/** The single reader store shared by the reader page and its panels. */
export function useReaderStore(): ReaderStore {
    if (!readerStore) {
        readerStore = createReaderStore();
    }

    return readerStore;
}
