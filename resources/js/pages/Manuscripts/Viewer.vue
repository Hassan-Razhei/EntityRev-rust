<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3';

import ManuscriptClient from '../../components/manuscripter/ManuscriptClient.vue';
import type { ManuscriptVersionData } from '../../composables/manuscriptStore';

const props = defineProps<{
    manuscript: ManuscriptVersionData;
    siblings: ManuscriptVersionData[];
    active_child_id: string | null;
}>();

const navigate = (pageId: string): void => {
    router.get(
        `/manuscripts/${props.manuscript.id}/viewer/${pageId}`,
        {},
        { preserveState: true, preserveScroll: true },
    );
};
</script>

<template>
    <Head :title="manuscript.title" />

    <div class="h-screen w-screen overflow-hidden bg-stone-900">
        <ManuscriptClient
            :manuscript="manuscript"
            :siblings="siblings"
            :active-child-id="active_child_id"
            @navigate="navigate"
        />
    </div>
</template>
