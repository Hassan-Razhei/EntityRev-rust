<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

import { internalHref, type RowAction } from '../../../composables/tableContracts';
import type { CellProps, CellRow } from '../cellRegistry';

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

const props = withDefaults(
    defineProps<
        CellProps<CellRow> & { rowActions?: RowAction<CellRow>[]; hideWhenEmpty?: boolean; iconOnly?: boolean }
    >(),
    {
        rowActions: () => [],
        hideWhenEmpty: false,
        iconOnly: false,
    },
);

const emit = defineEmits<{ action: [key: string] }>();

const page = usePage<TablePageProps>();
const can = computed<Record<string, boolean>>(() => page.props.auth?.user?.can ?? {});

// Every link field the cockpit rows actually carry, in display order, with
// the reference action icons used when the host renders icon-only actions.
const rowLinks: readonly RowLink[] = [
    { field: 'reader_url', label: 'قراءة' },
    { field: 'player_url', label: 'تشغيل' },
    { field: 'profile_url', label: 'الملف الشخصي' },
    { field: 'show_url', label: 'عرض' },
    { field: 'edit_url', label: 'تعديل' },
    { field: 'studio_url', label: 'الاستوديو' },
    { field: 'restore_url', label: 'استعادة' },
];

function linkIcon(field: string): string {
    switch (field) {
        case 'reader_url':
            return 'century' in props.row || 'shelf_number' in props.row ? '🔬' : '📖';
        case 'player_url':
            return 'bitrate' in props.row ? '🎧' : '🎬';
        case 'profile_url':
            return 'lifespan' in props.row || 'bio' in props.row ? '📚' : '📖';
        case 'show_url':
            return '👁️';
        case 'edit_url':
            return 'lifespan' in props.row ? '✏️' : '⚙️';
        case 'studio_url':
            return '✍️';
        case 'restore_url':
            return '♻️';
        default:
            return '🔗';
    }
}

interface ActionLink {
    field: string;
    label: string;
    icon: string;
    href: string;
}

const links = computed<ActionLink[]>(() =>
    rowLinks.flatMap(({ field, label }) => {
        const href = internalHref(props.row[field]);

        return href ? [{ field, label, icon: linkIcon(field), href }] : [];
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
    <div
        v-if="links.length > 0 || visibleActions.length > 0"
        class="flex items-center"
        :class="iconOnly ? 'flex-nowrap shrink-0 gap-0.5' : 'flex-wrap gap-1'"
    >
        <button
            v-for="action in visibleActions"
            :key="action.key"
            type="button"
            class="rounded-md border border-white/10 bg-white/5 text-[11px] leading-none font-extrabold whitespace-nowrap text-zinc-300 transition hover:border-emerald-500/30 hover:bg-emerald-500/10 hover:text-emerald-300 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            :class="iconOnly ? 'px-1 py-0.5' : 'px-2 py-0.5'"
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
            class="rounded-md border border-white/10 bg-white/5 font-extrabold whitespace-nowrap text-zinc-300 transition hover:border-emerald-500/30 hover:bg-emerald-500/10 hover:text-emerald-300 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            :class="iconOnly ? 'px-1 py-0 text-[10px] leading-4' : 'px-2 py-0.5 text-[10px]'"
            :title="link.label"
            :aria-label="link.label"
        >
            {{ iconOnly ? link.icon : link.label }}
        </Link>
    </div>
    <span v-else-if="!hideWhenEmpty" class="text-zinc-600">—</span>
</template>
