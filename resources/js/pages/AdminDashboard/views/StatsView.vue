<template>
    <section class="space-y-6">
        <header
            class="relative overflow-hidden rounded-3xl border border-indigo-500/20 bg-[var(--cockpit-surface)] p-6 sm:p-7"
        >
            <div
                class="pointer-events-none absolute -left-24 -top-28 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl"
                aria-hidden="true"
            />
            <div
                class="pointer-events-none absolute -bottom-24 right-1/3 h-48 w-48 rounded-full bg-violet-500/10 blur-3xl"
                aria-hidden="true"
            />

            <div class="relative flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0">
                    <p class="flex items-center gap-2 text-[11px] font-extrabold text-indigo-300">
                        <span class="h-1.5 w-1.5 rounded-full bg-indigo-400" aria-hidden="true" />
                        النظام / الإحصائيات
                    </p>
                    <h2 class="mt-2 text-2xl font-black text-white sm:text-3xl">لوحة المؤشرات والإحصائيات المركزية</h2>
                    <p class="mt-1 max-w-2xl text-sm leading-relaxed text-zinc-400">
                        رصد فوري لكافة قطاعات الأرشيف الرقمي ومسار النشر. اضغط على أي مؤشر للانتقال إلى قطاعه.
                    </p>
                </div>

                <div class="flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
                    <span class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-zinc-300">
                        {{ totalAssets.toLocaleString() }} أصل مؤرشف
                    </span>
                    <span class="rounded-full border border-indigo-500/25 bg-indigo-500/10 px-3 py-1.5 text-indigo-300">
                        {{ statusKeys.length }} حالة معرّفة
                    </span>
                </div>
            </div>
        </header>

        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
                v-for="asset in assets"
                :key="asset.key"
                type="button"
                class="group flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-right transition hover:-translate-y-0.5 hover:border-indigo-500/30 hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
                @click="emit('navigate', asset.key)"
            >
                <span class="flex items-center justify-between gap-2">
                    <span
                        class="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-300"
                    >
                        <svg
                            class="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="1.8"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path :d="asset.icon" />
                        </svg>
                    </span>
                    <span class="text-[9px] font-extrabold tracking-widest text-zinc-600" dir="ltr">
                        {{ asset.caption }}
                    </span>
                </span>

                <span class="mt-4 text-3xl font-black tabular-nums text-white">
                    {{ asset.total.toLocaleString() }}
                </span>
                <span class="text-xs font-bold text-zinc-400">{{ asset.label }}</span>

                <span
                    class="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-white/5"
                    role="img"
                    :aria-label="`توزيع حالات ${asset.label}`"
                >
                    <span
                        v-for="segment in asset.segments"
                        :key="segment.key"
                        class="h-full first:rounded-r-full last:rounded-l-full"
                        :style="{ width: `${segment.percent}%`, backgroundColor: segment.color }"
                        :title="`${segment.label}: ${segment.count}`"
                    />
                </span>

                <span class="mt-3 flex flex-wrap gap-1.5">
                    <span
                        v-for="status in asset.statuses"
                        :key="status.key"
                        class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                        :style="{
                            borderColor: `${status.color}33`,
                            backgroundColor: `${status.color}14`,
                            color: status.color,
                        }"
                    >
                        {{ status.label }}
                        <span class="tabular-nums opacity-80">{{ status.count.toLocaleString() }}</span>
                    </span>
                    <span v-if="asset.statuses.length === 0" class="text-[10px] font-bold text-zinc-600">
                        لا توجد حالات مسجلة بعد.
                    </span>
                </span>
            </button>
        </div>

        <div class="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
            <section class="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <header class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 class="text-sm font-black text-white">مسار النشر والتحقيق</h3>
                        <p class="mt-0.5 text-[11px] font-bold text-zinc-500">من المسودة إلى الاعتماد النهائي</p>
                    </div>
                    <span
                        class="rounded-full border border-violet-500/25 bg-violet-500/10 px-2.5 py-1 text-[10px] font-extrabold text-violet-300"
                    >
                        {{ funnelTotal.toLocaleString() }} مصنفاً في المسار
                    </span>
                </header>

                <ol class="mt-5 space-y-3">
                    <li v-for="(step, index) in funnelSteps" :key="step.key" class="flex items-center gap-3">
                        <span
                            class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[10px] font-black text-zinc-400"
                        >
                            {{ index + 1 }}
                        </span>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center justify-between gap-2 text-[11px] font-bold">
                                <span class="text-zinc-300">{{ step.label }}</span>
                                <span class="tabular-nums text-zinc-500">{{ step.count.toLocaleString() }}</span>
                            </div>
                            <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5" :title="step.hint">
                                <div
                                    class="h-full rounded-full"
                                    :style="{ width: `${step.width}%`, backgroundColor: step.color }"
                                />
                            </div>
                        </div>
                        <span class="w-9 shrink-0 text-left text-[10px] font-bold tabular-nums text-zinc-600">
                            {{ step.percent.toFixed(0) }}%
                        </span>
                    </li>
                </ol>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <header class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 class="text-sm font-black text-white">غرف الاستوديو</h3>
                        <p class="mt-0.5 text-[11px] font-bold text-zinc-500">الأصول قيد التحقيق والمراجعة</p>
                    </div>
                    <span
                        class="rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-[10px] font-extrabold text-sky-300"
                    >
                        {{ studioTotal.toLocaleString() }} قيد العمل
                    </span>
                </header>

                <div class="mt-4 grid gap-2 sm:grid-cols-2">
                    <button
                        v-for="card in studioCards"
                        :key="card.key"
                        type="button"
                        class="rounded-xl border border-white/10 bg-black/20 p-3 text-right transition hover:border-sky-500/30 hover:bg-white/[0.04]"
                        @click="emit('navigate', card.key)"
                    >
                        <span class="block text-xl font-black tabular-nums text-white">
                            {{ card.count.toLocaleString() }}
                        </span>
                        <span class="mt-0.5 block text-[10px] font-bold text-zinc-500">{{ card.label }}</span>
                    </button>
                </div>
            </section>
        </div>

        <section class="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <header class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-sm font-black text-white">بقية الكيانات</h3>
                <p class="text-[11px] font-bold text-zinc-500">انتقل مباشرة إلى أي قطاع</p>
            </header>

            <div class="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <button
                    v-for="kpi in entityKpis"
                    :key="kpi.key"
                    type="button"
                    class="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 px-3.5 py-2.5 text-right transition hover:border-white/25 hover:bg-white/[0.05]"
                    @click="emit('navigate', kpi.key)"
                >
                    <span class="text-[11px] font-bold text-zinc-400">{{ kpi.label }}</span>
                    <span class="text-sm font-black tabular-nums text-white">{{ kpi.count.toLocaleString() }}</span>
                </button>
            </div>
        </section>
    </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';

import type { CockpitStats, StatusMeta, ViewKey } from '../../../composables/useAdminCockpit';

const props = defineProps<{
    stats: CockpitStats;
    statusMeta: StatusMeta;
}>();

const emit = defineEmits<{
    navigate: [viewKey: ViewKey];
}>();

const icons = {
    books: 'M4 19.5A2.5 2.5 0 016.5 17H20M4 19.5V6a2 2 0 012-2h14v13H6.5A2.5 2.5 0 004 19.5z',
    manuscripts: 'M8 3h6l5 5v11a2 2 0 01-2 2H8a2 2 0 01-2-2V5a2 2 0 012-2zM14 3v5h5M9 13h6M9 17h4',
    audios: 'M9 18V5l12-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM21 16a3 3 0 11-6 0 3 3 0 016 0z',
    videos: 'M15 10l4.5-2.5v9L15 14M4 6h9a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V8a2 2 0 012-2z',
} as const;

interface StatusSlice {
    key: string;
    label: string;
    color: string;
    count: number;
}

interface AssetCard {
    key: ViewKey;
    label: string;
    caption: string;
    icon: string;
    total: number;
    statuses: StatusSlice[];
    segments: Array<StatusSlice & { percent: number }>;
}

const assetDefinitions = [
    { key: 'books', label: 'الكتب', caption: 'BOOKS', icon: icons.books },
    { key: 'manuscripts', label: 'المخطوطات', caption: 'MANUSCRIPTS', icon: icons.manuscripts },
    { key: 'audios', label: 'الصوتيات', caption: 'AUDIOS', icon: icons.audios },
    { key: 'videos', label: 'المرئيات', caption: 'VIDEOS', icon: icons.videos },
] as const;

/** Every status the asset actually holds, read from its `{asset}_{status}` counters. */
function statusSlices(asset: string): StatusSlice[] {
    return Object.entries(props.statusMeta)
        .filter(([status]) => `${asset}_${status}` in props.stats)
        .map(([status, meta]) => ({
            key: status,
            label: meta.label,
            color: meta.color,
            count: props.stats[`${asset}_${status}`] ?? 0,
        }));
}

const assets = computed<AssetCard[]>(() =>
    assetDefinitions.map((definition) => {
        const statuses = statusSlices(definition.key).filter((status) => status.count > 0);
        const sum = statuses.reduce((total, status) => total + status.count, 0);

        return {
            ...definition,
            total: props.stats[definition.key] ?? sum,
            statuses,
            segments: statuses.map((status) => ({
                ...status,
                percent: sum > 0 ? (status.count / sum) * 100 : 0,
            })),
        };
    }),
);

const totalAssets = computed(() =>
    ['books', 'manuscripts', 'audios', 'videos'].reduce((total, key) => total + (props.stats[key] ?? 0), 0),
);

const statusKeys = computed(() => Object.keys(props.statusMeta));

interface FunnelStep {
    key: string;
    label: string;
    hint: string;
    color: string;
    count: number;
    percent: number;
    width: number;
}

const funnelSteps = computed<FunnelStep[]>(() => {
    const definitions = [
        { key: 'funnel_drafts', label: 'مسودة قيد الإدخال', hint: 'مسودات بانتظار التفريغ', color: '#f59e0b' },
        { key: 'funnel_reviewed', label: 'التحقيق والمقابلة', hint: 'مفرغة ومطابقة', color: '#38bdf8' },
        { key: 'funnel_scholarly', label: 'الاعتماد والتحكيم', hint: 'مراجعة ومنهج ومحكّم', color: '#a855f7' },
        { key: 'funnel_published', label: 'منشور للعامة', hint: 'اعتمدت للنشر', color: '#10b981' },
    ];
    const counts = definitions.map((definition) => props.stats[definition.key] ?? 0);
    const max = Math.max(1, ...counts);
    const total = counts.reduce((sum, count) => sum + count, 0);

    return definitions.map((definition, index) => ({
        ...definition,
        count: counts[index],
        percent: total > 0 ? (counts[index] / total) * 100 : 0,
        width: (counts[index] / max) * 100,
    }));
});

const funnelTotal = computed(() => funnelSteps.value.reduce((sum, step) => sum + step.count, 0));

const studioCards = computed<Array<{ key: ViewKey; label: string; count: number }>>(() => [
    { key: 'studio-books', label: 'كتب قيد التحقيق', count: props.stats.studio_books ?? 0 },
    { key: 'studio-manuscripts', label: 'مخطوطات قيد العمل', count: props.stats.studio_manuscripts ?? 0 },
    { key: 'studio-audios', label: 'صوتيات قيد العمل', count: props.stats.studio_audios ?? 0 },
    { key: 'studio-videos', label: 'مرئيات قيد العمل', count: props.stats.studio_videos ?? 0 },
]);

const studioTotal = computed(() => studioCards.value.reduce((sum, card) => sum + card.count, 0));

const entityDefinitions: Array<{ key: ViewKey; label: string }> = [
    { key: 'authors', label: 'المؤلفون' },
    { key: 'publishers', label: 'الناشرون' },
    { key: 'categories', label: 'التصنيفات' },
    { key: 'tags', label: 'الأوسمة' },
    { key: 'collections', label: 'المجموعات' },
    { key: 'series', label: 'السلاسل' },
    { key: 'topics', label: 'الموضوعات' },
    { key: 'versions', label: 'الإصدارات' },
    { key: 'users', label: 'المستخدمون' },
    { key: 'activities', label: 'النشاطات' },
    { key: 'deletions', label: 'المهملات' },
];

const entityKpis = computed(() =>
    entityDefinitions.map((entity) => ({ ...entity, count: props.stats[entity.key] ?? 0 })),
);
</script>
