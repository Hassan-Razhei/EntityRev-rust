<template>
    <AssetTable :config="peopleTableConfig" :asset="items" :filters="filters" :stats="stats" />
</template>

<script setup lang="ts">
import { computed } from 'vue';

import AssetTable from '../../../components/table/AssetTable.vue';
import type { AssetTableConfig } from '../../../composables/tableContracts';
import type {
    AssetPage,
    CockpitFilters,
    CockpitStats,
    PeopleType,
    PersonRow,
} from '../../../composables/useAdminCockpit';
import { peopleConfigs } from '../assets/people';

const props = defineProps<{
    peopleType: PeopleType;
    items: AssetPage<PersonRow> | null;
    stats: CockpitStats;
    createUrl: string;
    filters: CockpitFilters;
}>();

const createLabels: Record<PeopleType, string> = {
    authors: 'إضافة مؤلف',
    publishers: 'إضافة ناشر',
};

// The per-row configs never use the row-typed callbacks, so the shared row
// union is the right contract for the orchestrator.
const peopleTableConfig = computed<AssetTableConfig<PersonRow>>(() => ({
    ...(peopleConfigs[props.peopleType] as AssetTableConfig<PersonRow>),
    createUrl: props.createUrl,
    createLabel: createLabels[props.peopleType],
}));
</script>
