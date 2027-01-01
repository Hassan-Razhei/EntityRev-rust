<template>
    <nav
        v-if="hasMultiplePages"
        class="mt-6 flex flex-wrap items-center justify-center gap-2"
        aria-label="ترقيم الصفحات"
    >
        <template v-for="(link, index) in links" :key="index">
            <Link
                v-if="link.url"
                :href="link.url"
                :aria-current="link.active ? 'page' : undefined"
                preserve-scroll
                class="rounded-lg border px-4 py-2 text-xs font-bold transition"
                :class="
                    link.active
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                        : 'border-white/10 text-gray-400 hover:border-white/30'
                "
            >
                {{ paginatorLabel(link.label) }}
            </Link>
            <span
                v-else
                class="rounded-lg border border-white/5 px-4 py-2 text-xs font-bold text-gray-600 dark:text-zinc-400"
            >
                {{ paginatorLabel(link.label) }}
            </span>
        </template>
    </nav>
</template>

<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';

import { paginatorLabel, type PaginatorLink } from '../../composables/resourceIndex';

const props = defineProps<{ links: PaginatorLink[] }>();

// A single page still yields previous/current/next links, so only show the nav
// when there is somewhere else to navigate.
const hasMultiplePages = computed(() => props.links.some((link) => Boolean(link.url) && !link.active));
</script>
