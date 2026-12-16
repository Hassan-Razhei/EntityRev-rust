<template>
    <section class="space-y-5">
        <header class="relative overflow-hidden rounded-3xl border border-amber-500/20 bg-[#0d0d10] p-6 sm:p-7">
            <div
                class="pointer-events-none absolute -left-24 -top-28 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl"
                aria-hidden="true"
            />

            <div class="relative flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0">
                    <p class="flex items-center gap-2 text-[11px] font-extrabold text-amber-300">
                        <span class="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                        النظام / {{ title }}
                    </p>
                    <h2 class="mt-2 text-2xl font-black text-white sm:text-3xl">{{ title }}</h2>
                    <p class="mt-1 max-w-2xl text-sm leading-relaxed text-zinc-400">{{ description }}</p>
                </div>

                <span
                    class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-extrabold text-zinc-300"
                >
                    الإجمالي: {{ total.toLocaleString() }}
                </span>
            </div>

            <div class="relative mt-4 flex flex-wrap gap-2 text-[10px] font-extrabold">
                <span class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-400">
                    المستخدمون {{ recentUsers.length.toLocaleString() }}
                </span>
                <span class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-400">
                    النشاطات {{ recentActivities.length.toLocaleString() }}
                </span>
                <span class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-zinc-400">
                    المهملات {{ deletions.length.toLocaleString() }}
                </span>
            </div>
        </header>

        <section
            v-if="systemType === 'users'"
            class="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
        >
            <header class="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 px-5 py-4">
                <div>
                    <h3 class="text-sm font-black text-white">أحدث الحسابات</h3>
                    <p class="mt-0.5 text-[11px] font-bold text-zinc-500">
                        آخر {{ recentUsers.length.toLocaleString() }} حساباً مسجلاً في المنظومة
                    </p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                    <span
                        v-for="entry in roleSummary"
                        :key="entry.role"
                        class="rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                        :class="roleTone(entry.role)"
                    >
                        {{ entry.label }} {{ entry.count }}
                    </span>
                </div>
            </header>

            <div class="overflow-x-auto">
                <table class="w-full min-w-[640px] text-right text-sm">
                    <thead
                        class="border-b border-white/10 bg-black/20 text-[10px] tracking-wider text-zinc-500 uppercase"
                    >
                        <tr>
                            <th class="px-5 py-3 font-extrabold">المستخدم</th>
                            <th class="px-5 py-3 font-extrabold">البريد الإلكتروني</th>
                            <th class="px-5 py-3 font-extrabold">الدور</th>
                            <th class="px-5 py-3 font-extrabold">تاريخ الانضمام</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-white/5">
                        <tr v-for="user in recentUsers" :key="user.id" class="transition hover:bg-white/[0.03]">
                            <td class="px-5 py-3">
                                <div class="flex items-center gap-2.5">
                                    <span
                                        class="flex h-8 w-8 items-center justify-center rounded-full border border-amber-500/20 bg-amber-500/10 text-[11px] font-black text-amber-300"
                                    >
                                        {{ user.name.trim().charAt(0) || '؟' }}
                                    </span>
                                    <span class="font-bold text-white">{{ user.name }}</span>
                                </div>
                            </td>
                            <td class="px-5 py-3 text-xs text-zinc-400" dir="ltr">{{ user.email }}</td>
                            <td class="px-5 py-3">
                                <span
                                    class="rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                                    :class="roleTone(user.role)"
                                >
                                    {{ roleLabel(user.role) }}
                                </span>
                            </td>
                            <td class="px-5 py-3 text-xs text-zinc-500">{{ user.created_at }}</td>
                        </tr>
                        <tr v-if="recentUsers.length === 0">
                            <td colspan="4" class="px-5 py-12 text-center text-xs font-bold text-zinc-500">
                                لا توجد حسابات مسجلة.
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>

        <section v-else-if="systemType === 'deletions'" class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-sm font-black text-white">سلة المحذوفات</h3>
                <span class="text-[11px] font-bold text-zinc-500">
                    تُحذف العناصر نهائياً بعد 30 يوماً من الحذف المبدئي
                </span>
            </div>

            <div v-if="deletions.length > 0" class="space-y-2">
                <article
                    v-for="row in deletions"
                    :key="row.id"
                    class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-amber-500/25 hover:bg-white/[0.045]"
                >
                    <div class="flex min-w-0 items-center gap-3">
                        <span
                            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-base"
                            :class="typeChipTone(row.type_chip)"
                        >
                            ♻️
                        </span>
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2">
                                <h4 class="truncate text-sm font-black text-white">{{ row.title }}</h4>
                                <span
                                    class="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-extrabold text-zinc-400"
                                >
                                    {{ row.type_label }}
                                </span>
                            </div>
                            <p class="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-zinc-500">
                                <span>حُذف {{ row.deleted_at_human }}</span>
                                <span class="h-1 w-1 rounded-full bg-zinc-700" aria-hidden="true" />
                                <span :class="remainingTone(row.days_remaining)">{{ row.days_remaining }}</span>
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        class="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-[11px] font-black text-amber-300 transition hover:border-amber-500/50 hover:bg-amber-500/20"
                        @click="restore(row)"
                    >
                        استعادة
                    </button>
                </article>
            </div>

            <div v-else class="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-16 text-center">
                <p class="text-lg font-black text-zinc-300">سلة المحذوفات فارغة</p>
                <p class="mt-1 text-xs text-zinc-500">لا توجد عناصر محذوفة مؤقتاً قابلة للاستعادة.</p>
            </div>
        </section>

        <section v-else class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-sm font-black text-white">الخط الزمني للنشاطات</h3>
                <span class="text-[11px] font-bold text-zinc-500">
                    آخر {{ recentActivities.length.toLocaleString() }} عملية مسجلة
                </span>
            </div>

            <ol v-if="recentActivities.length > 0" class="relative space-y-3">
                <span class="pointer-events-none absolute inset-y-2 right-[11px] w-px bg-white/10" aria-hidden="true" />

                <li v-for="activity in recentActivities" :key="activity.id" class="relative pr-8">
                    <span
                        class="absolute right-[7px] top-5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-4 ring-[#09090b]"
                        aria-hidden="true"
                    />
                    <article
                        class="rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-amber-500/20 hover:bg-white/[0.045]"
                    >
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex items-center gap-2.5">
                                <span
                                    class="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[11px] font-black text-zinc-300"
                                >
                                    {{ activity.user_avatar_char }}
                                </span>
                                <div>
                                    <p class="text-xs font-black text-white">{{ activity.user_name }}</p>
                                    <p class="text-[10px] font-bold text-zinc-500">{{ activity.created_at }}</p>
                                </div>
                            </div>
                            <span
                                class="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-extrabold text-amber-300"
                            >
                                {{ activityLabel(activity.activity_type) }}
                            </span>
                        </div>

                        <p v-if="activity.description" class="mt-2 text-xs leading-relaxed text-zinc-300">
                            {{ activity.description }}
                        </p>

                        <div class="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-bold text-zinc-500">
                            <span class="rounded-md bg-white/5 px-1.5 py-0.5">{{ entityLabel(activity.type) }}</span>
                            <span class="truncate text-zinc-400">{{ activity.entity_title }}</span>
                        </div>
                    </article>
                </li>
            </ol>

            <div v-else class="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-16 text-center">
                <p class="text-lg font-black text-zinc-300">لا توجد نشاطات مسجلة</p>
                <p class="mt-1 text-xs text-zinc-500">ستظهر العمليات هنا فور تنفيذها في المنظومة.</p>
            </div>
        </section>
    </section>
</template>

<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { computed } from 'vue';

import type {
    CockpitStats,
    DeletedRow,
    RecentActivity,
    RecentUser,
    SystemType,
} from '../../../composables/useAdminCockpit';

const props = defineProps<{
    systemType: SystemType;
    stats: CockpitStats;
    recentUsers: RecentUser[];
    deletions: DeletedRow[];
    recentActivities: RecentActivity[];
}>();

const labels: Record<SystemType, string> = {
    users: 'المستخدمون',
    deletions: 'المهملات',
    activities: 'النشاطات',
};

const descriptions: Record<SystemType, string> = {
    users: 'إدارة حسابات المشرفين والمحققين وأدوار الصلاحيات.',
    deletions: 'سلة المحذوفات مع نافذة الاستعادة قبل الحذف النهائي.',
    activities: 'سجل تدقيق الخط الزمني لكافة العمليات في المنظومة.',
};

const title = computed(() => labels[props.systemType]);
const description = computed(() => descriptions[props.systemType]);

const counts = computed<Record<SystemType, number>>(() => ({
    users: props.recentUsers.length,
    deletions: props.deletions.length,
    activities: props.recentActivities.length,
}));

const total = computed(() => props.stats[props.systemType] ?? counts.value[props.systemType]);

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

const roleSummary = computed(() => {
    const summary = new Map<string, number>();

    for (const user of props.recentUsers) summary.set(user.role, (summary.get(user.role) ?? 0) + 1);

    return [...summary.entries()]
        .map(([role, count]) => ({ role, label: roleLabel(role), count }))
        .sort((a, b) => b.count - a.count);
});

const activityLabels: Record<string, string> = {
    created: 'إنشاء',
    updated: 'تحديث',
    deleted: 'حذف',
    restored: 'استعادة',
};

function activityLabel(type: string): string {
    return activityLabels[type] ?? type;
}

const entityLabels: Record<string, string> = {
    book: 'كتاب',
    manuscript: 'مخطوطة',
    audio: 'صوتي',
    video: 'مرئي',
    content_node: 'عقدة محتوى',
    user: 'مستخدم',
};

function entityLabel(type: string): string {
    return entityLabels[type] ?? type;
}

const typeChipTones: Record<string, string> = {
    'chip-studio': 'border-indigo-500/25 bg-indigo-500/10 text-indigo-300',
    'chip-academic': 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    'chip-editor': 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    'chip-public': 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    'chip-admin': 'border-red-500/25 bg-red-500/10 text-red-300',
};

function typeChipTone(chip: string): string {
    return typeChipTones[chip] ?? 'border-white/10 bg-white/5 text-zinc-400';
}

function remainingTone(value: string): string {
    const days = Number.parseInt(value.replace(/[^\d]/g, ''), 10);

    if (!Number.isFinite(days)) return 'text-zinc-500';
    if (days <= 7) return 'text-red-400';
    if (days <= 14) return 'text-amber-400';

    return 'text-emerald-400';
}

function restore(row: DeletedRow): void {
    if (typeof window !== 'undefined' && !window.confirm(`استعادة «${row.title}» من سلة المحذوفات؟`)) return;

    router.post(row.restore_url);
}
</script>
