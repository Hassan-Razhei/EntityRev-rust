<template>
    <AssetTable :config="config" :asset="asset" :filters="filters" :stats="stats" :status-meta="statusMeta">
        <template #cell-progress="{ value }">
            <span class="tabular-nums text-emerald-300">{{ Number(value ?? 0) }}%</span>
        </template>
    </AssetTable>
</template>

<script setup lang="ts">
import { computed } from 'vue';

import AssetTable from '../../../components/table/AssetTable.vue';
import type {
    AssetPage,
    CockpitFilters,
    CockpitStats,
    StatusMeta,
    StudioRow,
    StudioType,
    VersionRow,
} from '../../../composables/useAdminCockpit';
import { studioConfigs } from '../assets/studio';

const props = defineProps<{
    studioType: StudioType;
    items: StudioRow[];
    studioAsset: AssetPage<StudioRow> | null;
    versions: VersionRow[];
    filters: CockpitFilters;
    stats: CockpitStats;
    statusMeta: StatusMeta;
}>();

const config = computed(() => studioConfigs[props.studioType]);

// The book queue and the version ledger are plain arrays; the three media
// queues are paginated assets carrying their own meta and server filters.
const asset = computed<AssetPage<StudioRow> | StudioRow[] | null>(() => {
    if (props.studioType === 'studio-books') return props.items;
    if (props.studioType === 'versions') return props.versions;

    return props.studioAsset;
});
</script>
