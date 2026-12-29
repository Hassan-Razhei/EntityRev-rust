import { computed, getCurrentInstance, onMounted, onUnmounted, ref, type ComputedRef, type Ref } from 'vue';

// ─── Backend contract ────────────────────────────────────────────────────────
// These interfaces mirror the serialized structs in
// src/actions/dashboard/cockpit.rs and src/actions/dashboard/stats.rs.

export interface PageMeta {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
}

export interface AssetPage<T> {
    data: T[];
    meta: PageMeta;
}

export interface BookRow {
    id: string;
    serial: string;
    title: string;
    slug: string;
    author: string | null;
    isbn: string | null;
    status: string;
    description: string | null;
    has_cover: boolean;
    has_file: boolean;
    created_at_human: string;
    reader_url: string;
    studio_url: string;
    edit_url: string;
    db: Record<string, unknown>;
}

export interface ManuscriptRow {
    id: string;
    serial: string;
    work_code: string | null;
    copy_symbol: string | null;
    title: string;
    original_title: string | null;
    slug: string;
    author: string | null;
    scribe: string | null;
    copy_date: string | null;
    century: string | null;
    parts_count: string | null;
    dimensions: string | null;
    lines_count: string | null;
    script_type: string | null;
    source_library: string | null;
    shelf_number: string | null;
    condition: string | null;
    status: string;
    notes: string | null;
    description: string | null;
    has_cover: boolean;
    has_file: boolean;
    created_at_human: string;
    reader_url: string;
    studio_url: string;
    edit_url: string;
    db: Record<string, unknown>;
}

export interface AudioRow {
    id: string;
    serial: string;
    event_code: string | null;
    copy_symbol: string | null;
    title: string;
    slug: string;
    author: string | null;
    duration: string | null;
    format: string | null;
    bitrate: string | null;
    sample_rate: string | null;
    file_size: string | null;
    status: string;
    description: string | null;
    created_at_human: string;
    player_url: string;
    studio_url: string;
    edit_url: string;
    db: Record<string, unknown>;
}

export interface VideoRow {
    id: string;
    serial: string;
    event_code: string | null;
    copy_symbol: string | null;
    title: string;
    slug: string;
    author: string | null;
    duration: string | null;
    format: string | null;
    file_size: string | null;
    status: string;
    description: string | null;
    created_at_human: string;
    player_url: string;
    studio_url: string;
    edit_url: string;
    db: Record<string, unknown>;
}

export interface AuthorRow {
    id: string;
    serial: string;
    name: string;
    slug: string;
    century_lived: string | null;
    lifespan: string | null;
    original_region: string | null;
    madhab: string | null;
    books_count: number;
    bio: string | null;
    profile_url: string;
    edit_url: string;
    db: Record<string, unknown>;
}

export interface PublisherRow {
    id: string;
    serial: string;
    name: string;
    slug: string;
    country: string | null;
    established_year: number | null;
    is_academic: boolean;
    versions_count: number;
    profile_url: string;
    edit_url: string;
    db: Record<string, unknown>;
}

export interface DeletedRow {
    id: string;
    title: string;
    type_label: string;
    deleted_at_human: string;
    days_remaining: string;
    restore_url: string;
}

export interface CategoryRow {
    id: string;
    serial_number: number;
    name: string;
    slug: string;
    books_count: number;
    show_url: string;
    edit_url: string;
    db: Record<string, unknown>;
}

export interface TagRow {
    id: string;
    serial_number: number;
    name: string;
    slug: string;
    books_count: number;
    db: Record<string, unknown>;
}

export interface VersionRow {
    id: string;
    title: string | null;
    edition_number: number;
    versionable_title: string | null;
    versionable_type: string;
    versionable_slug: string | null;
    publisher_name: string | null;
    format: string;
    file_size_human: string | null;
    created_at_human: string;
    db: Record<string, unknown>;
}

export interface StudioBookRow {
    id: string;
    serial_number: string;
    title: string;
    slug: string;
    author: string | null;
    current_node: string | null;
    editor_name: string | null;
    updated_at_human: string;
    studio_url: string;
    db: Record<string, unknown>;
}

export interface CollectionRow {
    id: string;
    name: string;
    description: string | null;
    is_public: boolean;
    user_name: string | null;
    entities_count: number;
    show_url: string;
    edit_url: string;
    created_at_human: string;
    db: Record<string, unknown>;
}

export interface SeriesRow {
    id: string;
    title: string;
    description: string | null;
    order_column: number;
    books_count: number;
    show_url: string;
    edit_url: string;
    created_at_human: string;
    db: Record<string, unknown>;
}

export interface TopicRow {
    id: string;
    name: string;
    slug: string;
    books_count: number;
    db: Record<string, unknown>;
}

export interface RecentActivity {
    id: string;
    type: string;
    activity_type: string;
    description: string | null;
    entity_title: string | null;
    user_name: string | null;
    user_avatar_char: string | null;
    created_at: string;
    db: Record<string, unknown>;
}

export interface RecentUser {
    id: string;
    name: string;
    email: string;
    role: string;
    created_at: string | null;
    db: Record<string, unknown>;
}

export interface StatusMetaEntry {
    label: string;
    color: string;
    group: string;
    weight: number;
}

export type StatusMeta = Record<string, StatusMetaEntry>;

export interface AssetStatuses {
    books: string[];
    manuscripts: string[];
    audios: string[];
    videos: string[];
}

/** Flat KPI map: entity totals, `{asset}_{status}` counters and studio funnel counts. */
export type CockpitStats = Record<string, number>;

/** Every prop the AdminDashboard cockpit page receives. */
export interface CockpitProps {
    stats: CockpitStats;
    statusMeta: StatusMeta;
    assetStatuses: AssetStatuses;
    recentActivities: RecentActivity[];
    recentUsers: RecentUser[];
    books: AssetPage<BookRow>;
    manuscripts: AssetPage<ManuscriptRow>;
    audios: AssetPage<AudioRow>;
    videos: AssetPage<VideoRow>;
    authors: AssetPage<AuthorRow>;
    publishers: AssetPage<PublisherRow>;
    deletions: DeletedRow[];
    categories: CategoryRow[];
    tags: TagRow[];
    versions: VersionRow[];
    studioBooks: StudioBookRow[];
    studioManuscripts: AssetPage<ManuscriptRow>;
    studioAudios: AssetPage<AudioRow>;
    studioVideos: AssetPage<VideoRow>;
    collections: CollectionRow[];
    series: SeriesRow[];
    topics: TopicRow[];
}

/** The subset of the cockpit props the data resolvers read. */
export type CockpitData = Partial<
    Pick<
        CockpitProps,
        | 'books'
        | 'manuscripts'
        | 'audios'
        | 'videos'
        | 'authors'
        | 'publishers'
        | 'versions'
        | 'studioBooks'
        | 'studioManuscripts'
        | 'studioAudios'
        | 'studioVideos'
        | 'collections'
        | 'series'
        | 'topics'
        | 'tags'
        | 'categories'
    >
>;

// ─── Shared list readers ────────────────────────────────────────────────────

/** The rows of a paginated asset, tolerating both the new envelope and a bare array. */
export function rowsOf<T>(asset: AssetPage<T> | T[] | null | undefined): T[] {
    if (Array.isArray(asset)) return asset;
    if (asset && Array.isArray(asset.data)) return asset.data;
    return [];
}

/** The pagination metadata of an asset, with a safe fallback for bare arrays. */
export function metaOf<T>(asset: AssetPage<T> | T[] | null | undefined): PageMeta {
    if (asset && !Array.isArray(asset) && asset.meta) return asset.meta;

    const total = Array.isArray(asset) ? asset.length : 0;

    return {
        total,
        per_page: 25,
        current_page: 1,
        last_page: 1,
        from: total > 0 ? 1 : null,
        to: total > 0 ? total : null,
    };
}

// ─── View catalog ──────────────────────────────────────────────────────────

export interface ViewCatalogEntry {
    title: string;
    group: string;
}

export const viewCatalog = {
    books: { title: 'الكتب', group: 'المكتبة' },
    manuscripts: { title: 'المخطوطات', group: 'المكتبة' },
    audios: { title: 'الصوتيات', group: 'المكتبة' },
    videos: { title: 'المرئيات', group: 'المكتبة' },
    authors: { title: 'المؤلفون', group: 'الأشخاص' },
    publishers: { title: 'الناشرون', group: 'الأشخاص' },
    categories: { title: 'التصنيفات', group: 'التنظيم' },
    tags: { title: 'الأوسمة', group: 'التنظيم' },
    collections: { title: 'المجموعات', group: 'التنظيم' },
    series: { title: 'السلاسل', group: 'التنظيم' },
    topics: { title: 'الموضوعات', group: 'التنظيم' },
    'studio-books': { title: 'الكتب', group: 'الاستوديو' },
    'studio-manuscripts': { title: 'المخطوطات', group: 'الاستوديو' },
    'studio-audios': { title: 'الصوتيات', group: 'الاستوديو' },
    'studio-videos': { title: 'المرئيات', group: 'الاستوديو' },
    versions: { title: 'الإصدارات', group: 'الاستوديو' },
    stats: { title: 'الإحصائيات', group: 'النظام' },
    ops: { title: 'العمليات', group: 'النظام' },
    users: { title: 'المستخدمون', group: 'النظام' },
    activities: { title: 'النشاطات', group: 'النظام' },
    deletions: { title: 'المهملات', group: 'النظام' },
    commands: { title: 'الأوامر', group: 'النظام' },
} as const satisfies Record<string, ViewCatalogEntry>;

export type ViewKey = keyof typeof viewCatalog;

export interface ViewGroup {
    id: string;
    label: string;
    icon: string;
    keys: ViewKey[];
}

const groupDefinitions = [
    { id: 'library', label: 'المكتبة', icon: '📚' },
    { id: 'people', label: 'الأشخاص', icon: '👥' },
    { id: 'taxonomy', label: 'التنظيم', icon: '🏷️' },
    { id: 'studio', label: 'الاستوديو', icon: '✍️' },
    { id: 'system', label: 'النظام', icon: '👑' },
] as const;

/** The sidebar groups, in display order, derived from the catalog. */
export const viewGroups: ViewGroup[] = groupDefinitions.map((group) => ({
    ...group,
    keys: (Object.keys(viewCatalog) as ViewKey[]).filter((key) => viewCatalog[key].group === group.label),
}));

export const libraryViewKeys = ['books', 'manuscripts', 'audios', 'videos'] as const;
export const peopleViewKeys = ['authors', 'publishers'] as const;
export const taxonomyViewKeys = ['collections', 'series', 'topics', 'tags', 'categories'] as const;
export const studioViewKeys = [
    'studio-books',
    'studio-manuscripts',
    'studio-audios',
    'studio-videos',
    'versions',
] as const;
export const systemViewKeys = ['users', 'deletions', 'activities'] as const;

export type LibraryType = (typeof libraryViewKeys)[number];
export type PeopleType = (typeof peopleViewKeys)[number];
export type TaxonomyType = (typeof taxonomyViewKeys)[number];
export type StudioType = (typeof studioViewKeys)[number];
export type SystemType = (typeof systemViewKeys)[number];

export type LibraryRow = BookRow | ManuscriptRow | AudioRow | VideoRow;
export type PersonRow = AuthorRow | PublisherRow;
export type TaxonomyRow = CollectionRow | SeriesRow | TopicRow | TagRow | CategoryRow;
export type StudioRow = StudioBookRow | BookRow | ManuscriptRow | AudioRow | VideoRow | VersionRow;

/**
 * Resolve a location hash to a view key.
 *
 * Accepts the flat reference form (`#books`) and a grouped form
 * (`#library/books`); anything unknown falls back to the stats overview.
 */
export function resolveViewKey(hash: string): ViewKey {
    const raw = hash.replace(/^#/, '').trim();
    if (!raw) return 'stats';
    if (Object.prototype.hasOwnProperty.call(viewCatalog, raw)) return raw as ViewKey;

    const segment = raw.split('/').filter(Boolean).pop() ?? '';
    if (Object.prototype.hasOwnProperty.call(viewCatalog, segment)) return segment as ViewKey;

    return 'stats';
}

// ─── Shared query string ───────────────────────────────────────────────────

/** The shared query parameters of every cockpit list. */
export interface CockpitFilters {
    page: number;
    per_page: number;
    status: string | null;
    search: string | null;
    sort: string | null;
    direction: 'asc' | 'desc' | null;
    category: string | null;
}

/** Parse the cockpit query string out of an Inertia page URL. */
export function parseCockpitQuery(url: string): CockpitFilters {
    const query = url.split('#')[0].split('?')[1] ?? '';
    const params = new URLSearchParams(query);
    const page = Number.parseInt(params.get('page') ?? '', 10);
    const perPage = Number.parseInt(params.get('per_page') ?? '', 10);
    const direction = params.get('direction');
    const rawSearch = params.get('search');
    const trimmedSearch = rawSearch?.trim() ?? '';

    return {
        page: Number.isFinite(page) && page > 0 ? page : 1,
        per_page: Number.isFinite(perPage) && perPage > 0 ? Math.min(100, Math.max(1, perPage)) : 25,
        status: params.get('status'),
        search: trimmedSearch || null,
        sort: params.get('sort'),
        direction: direction === 'asc' || direction === 'desc' ? direction : null,
        category: params.get('category'),
    };
}

// ─── Composable ───────────────────────────────────────────────────────────

export interface AdminCockpit {
    currentViewKey: Ref<ViewKey>;
    currentGroupTitle: ComputedRef<string>;
    currentViewTitle: ComputedRef<string>;
    isSidebarCollapsed: Ref<boolean>;
    isMobileNavOpen: Ref<boolean>;
    collapsedGroups: Ref<Record<string, boolean>>;
    allGroupsExpanded: ComputedRef<boolean>;
    allGroupsCollapsed: ComputedRef<boolean>;
    viewCatalog: typeof viewCatalog;
    rowsOf: typeof rowsOf;
    metaOf: typeof metaOf;
    loadView: (viewKey: ViewKey) => void;
    toggleSidebar: () => void;
    toggleMobileNav: () => void;
    closeMobileNav: () => void;
    toggleGroup: (groupId: string) => void;
    expandAllGroups: () => void;
    collapseAllGroups: () => void;
    getLibraryAsset: (key: LibraryType) => AssetPage<LibraryRow> | null;
    getPeopleAsset: (key: PeopleType) => AssetPage<PersonRow> | null;
    getStudioItems: (key: StudioType) => StudioRow[];
    getStudioAsset: (key: StudioType) => AssetPage<StudioRow> | null;
    getTaxonomyItems: (key: TaxonomyType) => TaxonomyRow[];
}

/**
 * Cockpit state: hash routing, sidebar/accordion state and the sector data
 * resolvers. Pure Vue, no DOM queries and no Inertia dependency.
 */
const SIDEBAR_STORAGE_KEY = 'adminCockpitSidebarCollapsed';

function storedSidebarCollapsed(): boolean {
    if (typeof localStorage === 'undefined') return false;

    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
}

export function useAdminCockpit(data: CockpitData = {}): AdminCockpit {
    const currentViewKey = ref<ViewKey>('stats');
    const isSidebarCollapsed = ref(storedSidebarCollapsed());
    const isMobileNavOpen = ref(false);
    const collapsedGroups = ref<Record<string, boolean>>({});

    const currentGroupTitle = computed(() => viewCatalog[currentViewKey.value].group);
    const currentViewTitle = computed(() => viewCatalog[currentViewKey.value].title);

    const allGroupsExpanded = computed(() => viewGroups.every((group) => !collapsedGroups.value[group.id]));
    const allGroupsCollapsed = computed(() => viewGroups.every((group) => collapsedGroups.value[group.id]));

    function loadView(viewKey: ViewKey): void {
        const changed = currentViewKey.value !== viewKey;
        currentViewKey.value = viewKey;
        isMobileNavOpen.value = false;

        if (typeof window === 'undefined') return;

        if (window.location.hash !== `#${viewKey}`) {
            window.history.replaceState(window.history.state, '', `#${viewKey}`);
        }
        if (changed && typeof window.scrollTo === 'function') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    function toggleSidebar(): void {
        if (typeof window === 'undefined') return;

        if (window.matchMedia('(min-width: 1024px)').matches) {
            isSidebarCollapsed.value = !isSidebarCollapsed.value;

            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isSidebarCollapsed.value));
            }
        } else {
            isMobileNavOpen.value = !isMobileNavOpen.value;
        }
    }

    function toggleMobileNav(): void {
        isMobileNavOpen.value = !isMobileNavOpen.value;
    }

    function closeMobileNav(): void {
        isMobileNavOpen.value = false;
    }

    function toggleGroup(groupId: string): void {
        collapsedGroups.value = {
            ...collapsedGroups.value,
            [groupId]: !collapsedGroups.value[groupId],
        };
    }

    function expandAllGroups(): void {
        collapsedGroups.value = {};
    }

    function collapseAllGroups(): void {
        collapsedGroups.value = Object.fromEntries(viewGroups.map((group) => [group.id, true]));
    }

    function getLibraryAsset(key: LibraryType): AssetPage<LibraryRow> | null {
        return data[key] ?? null;
    }

    function getPeopleAsset(key: PeopleType): AssetPage<PersonRow> | null {
        return data[key] ?? null;
    }

    function getStudioItems(key: StudioType): StudioRow[] {
        switch (key) {
            case 'studio-books':
                return data.studioBooks ?? [];
            case 'studio-manuscripts':
                return rowsOf(data.studioManuscripts);
            case 'studio-audios':
                return rowsOf(data.studioAudios);
            case 'studio-videos':
                return rowsOf(data.studioVideos);
            case 'versions':
                return data.versions ?? [];
            default:
                return [];
        }
    }

    function getStudioAsset(key: StudioType): AssetPage<StudioRow> | null {
        switch (key) {
            case 'studio-manuscripts':
                return data.studioManuscripts ?? null;
            case 'studio-audios':
                return data.studioAudios ?? null;
            case 'studio-videos':
                return data.studioVideos ?? null;
            default:
                return null;
        }
    }

    function getTaxonomyItems(key: TaxonomyType): TaxonomyRow[] {
        switch (key) {
            case 'collections':
                return data.collections ?? [];
            case 'series':
                return data.series ?? [];
            case 'topics':
                return data.topics ?? [];
            case 'tags':
                return data.tags ?? [];
            case 'categories':
                return data.categories ?? [];
            default:
                return [];
        }
    }

    if (getCurrentInstance()) {
        let hashListener: (() => void) | null = null;

        onMounted(() => {
            if (typeof window === 'undefined') return;

            hashListener = (): void => loadView(resolveViewKey(window.location.hash));

            loadView(resolveViewKey(window.location.hash));
            window.addEventListener('hashchange', hashListener);
            window.addEventListener('popstate', hashListener);
        });

        onUnmounted(() => {
            if (typeof window === 'undefined' || !hashListener) return;
            window.removeEventListener('hashchange', hashListener);
            window.removeEventListener('popstate', hashListener);
            hashListener = null;
        });
    }

    return {
        currentViewKey,
        currentGroupTitle,
        currentViewTitle,
        isSidebarCollapsed,
        isMobileNavOpen,
        collapsedGroups,
        allGroupsExpanded,
        allGroupsCollapsed,
        viewCatalog,
        rowsOf,
        metaOf,
        loadView,
        toggleSidebar,
        toggleMobileNav,
        closeMobileNav,
        toggleGroup,
        expandAllGroups,
        collapseAllGroups,
        getLibraryAsset,
        getPeopleAsset,
        getStudioItems,
        getStudioAsset,
        getTaxonomyItems,
    };
}
