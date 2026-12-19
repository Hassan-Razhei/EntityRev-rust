<template>
    <AssetTable
        v-if="libraryType === 'books'"
        :config="booksTableConfig"
        :asset="booksAsset"
        :filters="filters"
        :stats="stats"
        :status-meta="statusMeta"
        :asset-statuses="assetStatuses"
    />

    <AssetTable
        v-else-if="libraryType === 'manuscripts'"
        :config="manuscriptsTableConfig"
        :asset="manuscriptsAsset"
        :filters="filters"
        :stats="stats"
        :status-meta="statusMeta"
        :asset-statuses="assetStatuses"
    />

    <AssetTable
        v-else-if="libraryType === 'audios'"
        :config="audiosTableConfig"
        :asset="audiosAsset"
        :filters="filters"
        :stats="stats"
        :status-meta="statusMeta"
        :asset-statuses="assetStatuses"
    />

    <AssetTable
        v-else
        :config="videosTableConfig"
        :asset="videosAsset"
        :filters="filters"
        :stats="stats"
        :status-meta="statusMeta"
        :asset-statuses="assetStatuses"
    />
</template>

<script setup lang="ts">
import { computed } from 'vue';

import {
    metaOf,
    rowsOf,
    type AssetPage,
    type AssetStatuses,
    type AudioRow,
    type BookRow,
    type CategoryRow,
    type CockpitFilters,
    type CockpitStats,
    type CollectionRow,
    type LibraryRow,
    type LibraryType,
    type ManuscriptRow,
    type SeriesRow,
    type StatusMeta,
    type VideoRow,
} from '../../../composables/useAdminCockpit';
import type { AssetTableConfig, AttachTargets } from '../../../composables/tableContracts';
import AssetTable from '../../../components/table/AssetTable.vue';
import { libraryConfigs } from '../assets/library';

const props = defineProps<{
    libraryType: LibraryType;
    items: AssetPage<LibraryRow> | LibraryRow[] | null;
    stats: CockpitStats;
    statusMeta: StatusMeta;
    assetStatuses: AssetStatuses;
    categories: CategoryRow[];
    collections: CollectionRow[];
    series: SeriesRow[];
    createUrl: string;
    filters: CockpitFilters;
}>();

// ─── Runtime config ──────────────────────────────────────────────────────
// The static per-asset config lives in assets/library.ts; the create URL and
// the real category rows arrive as props. `books_count` only counts books, so
// it is shown on the books list alone.

const categoryOptions = computed(() =>
    props.categories.map((category) => ({
        value: category.id,
        label: props.libraryType === 'books' ? `${category.name} (${category.books_count})` : category.name,
    })),
);

const attachTargets = computed<AttachTargets>(() => ({
    collections: props.collections.map((collection) => ({ id: collection.id, name: collection.name })),
    series: props.series.map((series) => ({ id: series.id, name: series.title })),
}));

function withRuntime<T extends { id: string }>(config: AssetTableConfig<T>): AssetTableConfig<T> {
    return {
        ...config,
        createUrl: props.createUrl,
        categoryOptions: categoryOptions.value,
        attachTargets: attachTargets.value,
    };
}

const booksTableConfig = computed(() => withRuntime(libraryConfigs.books));
const manuscriptsTableConfig = computed(() => withRuntime(libraryConfigs.manuscripts));
const audiosTableConfig = computed(() => withRuntime(libraryConfigs.audios));
const videosTableConfig = computed(() => withRuntime(libraryConfigs.videos));

// ─── Rows ────────────────────────────────────────────────────────────────
// `items` holds the asset of the active library type; one row guard per type
// narrows the union to the row shape the matching table is generic over.

function isBookRow(row: LibraryRow): row is BookRow {
    return 'isbn' in row;
}

function isManuscriptRow(row: LibraryRow): row is ManuscriptRow {
    return 'century' in row;
}

function isAudioRow(row: LibraryRow): row is AudioRow {
    return 'bitrate' in row;
}

function isVideoRow(row: LibraryRow): row is VideoRow {
    return 'duration' in row && !('bitrate' in row);
}

function assetOf<T extends LibraryRow>(guard: (row: LibraryRow) => row is T): AssetPage<T> {
    return { data: rowsOf(props.items).filter(guard), meta: metaOf(props.items) };
}

const booksAsset = computed<AssetPage<BookRow>>(() => assetOf(isBookRow));
const manuscriptsAsset = computed<AssetPage<ManuscriptRow>>(() => assetOf(isManuscriptRow));
const audiosAsset = computed<AssetPage<AudioRow>>(() => assetOf(isAudioRow));
const videosAsset = computed<AssetPage<VideoRow>>(() => assetOf(isVideoRow));
</script>
