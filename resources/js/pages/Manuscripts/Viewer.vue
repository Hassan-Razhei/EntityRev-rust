<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3';
import { computed } from 'vue';

import ManuscriptClient from '../../components/manuscripter/ManuscriptClient.vue';
import type { ManuscriptVersionData } from '../../composables/manuscriptStore';

const props = defineProps<{
    manuscript: ManuscriptVersionData;
    siblings: ManuscriptVersionData[];
    active_child_id: string | null;
}>();

const backHref = computed(() => {
    const base = `/manuscripts/${props.manuscript.id}`;

    if (typeof window === 'undefined') {
        return base;
    }

    const returnTo = new URLSearchParams(window.location.search).get('return_to');

    if (!returnTo || returnTo.length > 2048 || !returnTo.startsWith('/superadmin/dashboard')) {
        return base;
    }

    const next = returnTo.charAt('/superadmin/dashboard'.length);
    if (next !== '' && next !== '?' && next !== '#') {
        return base;
    }

    return `${base}?return_to=${encodeURIComponent(returnTo)}`;
});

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
            :back-href="backHref"
            @navigate="navigate"
        />
    </div>
</template>
