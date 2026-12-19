<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

import type { RowAction } from '../../../composables/tableContracts';
import { internalHref, type CellProps, type CellRow } from '../cellRegistry';

interface RowLink {
    field: string;
    label: string;
}

interface TablePageProps {
    [key: string]: unknown;
    auth?: {
        user?: {
            can?: Record<string, boolean>;
        } | null;
    };
}

const props = withDefaults(defineProps<CellProps<CellRow> & { rowActions?: RowAction<CellRow>[] }>(), {
    rowActions: () => [],
});

const emit = defineEmits<{ action: [key: string] }>();

const page = usePage<TablePageProps>();
const can = computed<Record<string, boolean>>(() => page.props.auth?.user?.can ?? {});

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

const visibleActions = computed<RowAction<CellRow>[]>(() =>
    props.rowActions.filter((action) => {
        if (action.ability && can.value[action.ability] !== true) return false;
        if (action.visible && !action.visible(props.row)) return false;

        return true;
    }),
);
</script>

<template>
    <div v-if="links.length > 0 || visibleActions.length > 0" class="flex flex-wrap items-center gap-1">
        <button
            v-for="action in visibleActions"
            :key="action.key"
            type="button"
            class="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] leading-none font-extrabold whitespace-nowrap text-zinc-300 transition hover:border-emerald-500/30 hover:bg-emerald-500/10 hover:text-emerald-300 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            :title="action.label"
            :aria-label="action.label"
            :data-action="action.key"
            @click="emit('action', action.key)"
        >
            {{ action.icon ?? action.label }}
        </button>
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
