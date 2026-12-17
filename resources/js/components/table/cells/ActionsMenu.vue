<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';

import { internalHref, type CellProps, type CellRow } from '../cellRegistry';

interface RowLink {
    field: string;
    label: string;
}

const props = defineProps<CellProps<CellRow>>();

// Every link field the cockpit rows actually carry, in display order.
const rowLinks: readonly RowLink[] = [
    { field: 'reader_url', label: 'قراءة' },
    { field: 'player_url', label: 'تشغيل' },
    { field: 'profile_url', label: 'الملف الشخصي' },
    { field: 'show_url', label: 'عرض' },
    { field: 'edit_url', label: 'تعديل' },
    { field: 'studio_url', label: 'الاستوديو' },
    { field: 'restore_url', label: 'استعادة' },
];

interface ActionLink {
    field: string;
    label: string;
    href: string;
}

const links = computed<ActionLink[]>(() =>
    rowLinks.flatMap(({ field, label }) => {
        const href = internalHref(props.row[field]);

        return href ? [{ field, label, href }] : [];
    }),
);
</script>

<template>
    <div v-if="links.length > 0" class="flex flex-wrap items-center gap-1">
        <Link
            v-for="link in links"
            :key="link.field"
            :href="link.href"
            class="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-zinc-300 transition hover:border-emerald-500/30 hover:bg-emerald-500/10 hover:text-emerald-300 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
        >
            {{ link.label }}
        </Link>
    </div>
    <span v-else class="text-zinc-600">—</span>
</template>
