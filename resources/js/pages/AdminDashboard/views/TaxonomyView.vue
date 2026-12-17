<template>
    <AssetTable :config="activeConfig" :asset="items" :filters="filters" :stats="stats">
        <template #cell-visibility="{ row }">
            <span
                v-if="'is_public' in row"
                class="rounded-full border px-2.5 py-0.5 text-[10px] font-black"
                :class="
                    row.is_public
                        ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-500/20 bg-amber-500/10 text-amber-300'
                "
            >
                {{ row.is_public ? 'عامة' : 'خاصة' }}
            </span>
        </template>
    </AssetTable>
</template>

<script setup lang="ts">
import { computed } from 'vue';

import AssetTable from '../../../components/table/AssetTable.vue';
import type { AssetTableConfig } from '../../../composables/tableContracts';
import type { CockpitFilters, CockpitStats, TaxonomyRow, TaxonomyType } from '../../../composables/useAdminCockpit';
import { taxonomyConfigs } from '../assets/taxonomy';

const props = defineProps<{
    taxonomyType: TaxonomyType;
    items: TaxonomyRow[];
    filters: CockpitFilters;
    stats: CockpitStats;
}>();

// The config and the rows always match `taxonomyType`; the map's precise row
// types cannot survive one indexed access, so widen the selected config to the
// shared row union the table renders.
const activeConfig = computed(() => taxonomyConfigs[props.taxonomyType] as AssetTableConfig<TaxonomyRow>);
</script>
