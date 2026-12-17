<template>
    <AssetTable
        v-if="systemType === 'users'"
        :config="systemConfigs.users"
        :asset="recentUsers"
        :filters="filters"
        :stats="stats"
    >
        <template #cell-role="{ row }">
            <span class="rounded-full border px-2 py-0.5 text-[10px] font-extrabold" :class="roleTone(row.role)">
                {{ roleLabel(row.role) }}
            </span>
        </template>
    </AssetTable>

    <AssetTable
        v-else-if="systemType === 'deletions'"
        :config="systemConfigs.deletions"
        :asset="deletions"
        :filters="filters"
        :stats="stats"
    >
        <template #cell-days="{ row }">
            <span class="text-xs font-bold" :class="remainingTone(row.days_remaining)">{{ row.days_remaining }}</span>
        </template>

        <template #cell-actions="{ row }">
            <button
                type="button"
                class="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-[11px] font-black text-amber-300 transition hover:border-amber-500/50 hover:bg-amber-500/20"
                @click="restore(row)"
            >
                استعادة
            </button>
        </template>
    </AssetTable>

    <AssetTable v-else :config="systemConfigs.activities" :asset="recentActivities" :filters="filters" :stats="stats">
        <template #cell-activity="{ row }">
            <span
                class="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-extrabold text-amber-300"
            >
                {{ activityLabel(row.activity_type) }}
            </span>
        </template>
    </AssetTable>
</template>

<script setup lang="ts">
import { router } from '@inertiajs/vue3';

import AssetTable from '../../../components/table/AssetTable.vue';
import { internalHref } from '../../../components/table/cellRegistry';
import type {
    CockpitFilters,
    CockpitStats,
    DeletedRow,
    RecentActivity,
    RecentUser,
    SystemType,
} from '../../../composables/useAdminCockpit';
import { systemConfigs } from '../assets/system';

defineProps<{
    systemType: SystemType;
    stats: CockpitStats;
    recentUsers: RecentUser[];
    deletions: DeletedRow[];
    recentActivities: RecentActivity[];
    filters: CockpitFilters;
}>();

const roleLabels: Record<string, string> = {
    super_admin: 'مشرف عام',
    system_auditor: 'مدقق نظام',
    chief_editor: 'رئيس المحررين',
    editor: 'محرر',
    transcriber: 'مفرّغ',
    reviewer: 'مراجع',
    viewer: 'مشاهد',
};

function roleLabel(role: string): string {
    return roleLabels[role] ?? role;
}

function roleTone(role: string): string {
    switch (role) {
        case 'super_admin':
            return 'border-red-500/25 bg-red-500/10 text-red-300';
        case 'system_auditor':
            return 'border-amber-500/25 bg-amber-500/10 text-amber-300';
        case 'chief_editor':
            return 'border-violet-500/25 bg-violet-500/10 text-violet-300';
        case 'editor':
            return 'border-sky-500/25 bg-sky-500/10 text-sky-300';
        case 'transcriber':
            return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300';
        default:
            return 'border-white/10 bg-white/5 text-zinc-400';
    }
}

const activityLabels: Record<string, string> = {
    created: 'إنشاء',
    updated: 'تحديث',
    deleted: 'حذف',
    restored: 'استعادة',
};

function activityLabel(type: string): string {
    return activityLabels[type] ?? type;
}

function remainingTone(value: string): string {
    const days = Number.parseInt(value.replace(/[^\d]/g, ''), 10);

    if (!Number.isFinite(days)) return 'text-zinc-500';
    if (days <= 7) return 'text-red-400';
    if (days <= 14) return 'text-amber-400';

    return 'text-emerald-400';
}

function restore(row: DeletedRow): void {
    const href = internalHref(row.restore_url);
    if (!href) return;

    if (typeof window !== 'undefined' && !window.confirm(`استعادة «${row.title}» من سلة المحذوفات؟`)) return;

    router.post(href);
}
</script>
