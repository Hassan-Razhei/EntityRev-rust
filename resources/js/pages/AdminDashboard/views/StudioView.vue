<template>
    <section class="space-y-5" aria-labelledby="studio-heading">
        <header
            class="relative overflow-hidden rounded-2xl border border-indigo-500/20 bg-gradient-to-l from-indigo-500/10 via-[#121216] to-[#0d0d10] p-6"
        >
            <div
                class="pointer-events-none absolute -left-24 -top-24 h-56 w-56 rounded-full bg-indigo-500/10 blur-3xl"
                aria-hidden="true"
            ></div>

            <div class="relative flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0">
                    <p class="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-indigo-300">
                        <span>الاستوديو</span>
                        <span class="text-indigo-300/40" aria-hidden="true">/</span>
                        <span>{{ title }}</span>
                    </p>
                    <h2 id="studio-heading" class="mt-1 flex items-center gap-2 text-2xl font-black text-white">
                        <span aria-hidden="true">{{ icon }}</span>
                        <span>{{ title }}</span>
                    </h2>
                    <p class="mt-1 max-w-2xl text-sm leading-6 text-zinc-400">{{ description }}</p>
                </div>

                <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-zinc-300">
                        العناصر: {{ items.length.toLocaleString() }}
                    </span>
                    <span class="rounded-full border border-sky-500/20 bg-sky-500/10 px-3 py-1 text-sky-200">
                        الإصدارات: {{ versions.length.toLocaleString() }}
                    </span>
                </div>
            </div>
        </header>

        <div
            class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3"
        >
            <div class="relative w-full sm:max-w-sm">
                <label for="studio-search" class="sr-only">بحث في {{ title }}</label>
                <svg
                    class="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-zinc-500"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                </svg>
                <input
                    id="studio-search"
                    v-model="searchQuery"
                    type="search"
                    :placeholder="`بحث في ${title}...`"
                    class="w-full rounded-xl border border-white/10 bg-black/25 py-2 pe-9 ps-10 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-indigo-500/40 focus:ring-2 focus:ring-indigo-500/20 [&::-webkit-search-cancel-button]:appearance-none"
                />
                <button
                    v-if="searchQuery"
                    type="button"
                    class="absolute inset-y-0 end-2 my-auto flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/10 hover:text-white"
                    aria-label="مسح البحث"
                    @click="searchQuery = ''"
                >
                    <svg
                        class="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
            </div>

            <p class="text-[11px] font-bold text-zinc-500" aria-live="polite">
                {{ activeCount.toLocaleString() }} من {{ totalCount.toLocaleString() }} عنصر
            </p>
        </div>

        <div
            v-if="activeCount === 0"
            class="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-14 text-center"
            role="status"
        >
            <p class="text-3xl" aria-hidden="true">{{ searchQuery.trim() ? '🔍' : icon }}</p>
            <p class="mt-3 text-sm font-black text-zinc-300">
                {{ searchQuery.trim() ? 'لا توجد نتائج مطابقة' : emptyTitle }}
            </p>
            <p class="mt-1 text-xs text-zinc-500">
                {{
                    searchQuery.trim()
                        ? 'جرّب تعديل كلمات البحث أو امسح الحقل لعرض كل العناصر.'
                        : 'ستظهر هنا العناصر فور توفرها في الاستوديو.'
                }}
            </p>
            <button
                v-if="searchQuery.trim()"
                type="button"
                class="mt-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2 text-xs font-bold text-indigo-200 transition hover:bg-indigo-500/20"
                @click="searchQuery = ''"
            >
                مسح البحث
            </button>
        </div>

        <template v-else>
            <!-- Versions: edition ledger -->
            <div
                v-if="studioType === 'versions'"
                class="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d10]"
            >
                <div
                    class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.02] px-4 py-3"
                >
                    <h3 class="text-xs font-black text-white">سجل الإصدارات والنسخ</h3>
                    <span class="text-[10px] font-bold text-zinc-500">
                        {{ activeVersions.length.toLocaleString() }} إصدار معروض
                    </span>
                </div>

                <ul class="divide-y divide-white/5">
                    <li
                        v-for="version in activeVersions"
                        :key="version.id"
                        class="flex flex-wrap items-start gap-3 px-4 py-4 transition hover:bg-white/[0.03]"
                    >
                        <span
                            class="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl border border-sky-500/20 bg-sky-500/10 font-mono leading-none text-sky-300"
                            :title="`الإصدار ${version.edition_number}`"
                        >
                            <span class="text-[8px] font-bold opacity-70">v</span>
                            <span class="text-xs font-black">{{ version.edition_number }}</span>
                        </span>

                        <div class="min-w-0 flex-1">
                            <p class="truncate text-sm font-bold text-white" :title="version.title">
                                {{ version.title }}
                            </p>
                            <p class="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-zinc-500">
                                <span class="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-zinc-300">
                                    {{ versionableTypeLabel(version.versionable_type) }}
                                </span>
                                <span class="truncate">{{ version.versionable_title }}</span>
                                <span
                                    v-if="version.versionable_slug"
                                    class="truncate font-mono text-zinc-600"
                                    dir="ltr"
                                >
                                    /{{ version.versionable_slug }}
                                </span>
                                <span class="text-zinc-700" aria-hidden="true">·</span>
                                <span>{{ version.publisher_name }}</span>
                            </p>
                        </div>

                        <div class="flex shrink-0 flex-wrap items-center gap-1.5 text-[10px] font-bold">
                            <span class="rounded-full border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-sky-300">
                                {{ version.format }}
                            </span>
                            <span class="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-zinc-300">
                                {{ version.file_size_human }}
                            </span>
                            <span class="text-zinc-600">{{ version.created_at_human }}</span>
                        </div>
                    </li>
                </ul>
            </div>

            <!-- Studio assets: editorial cards -->
            <div v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <article
                    v-for="record in activeRecords"
                    :key="record.id"
                    class="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0d0d10] p-5 transition hover:border-indigo-500/30 hover:bg-white/[0.04]"
                >
                    <div class="flex items-start justify-between gap-3">
                        <div class="flex min-w-0 items-start gap-3">
                            <span
                                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-lg"
                                aria-hidden="true"
                            >
                                {{ record.icon }}
                            </span>
                            <div class="min-w-0">
                                <p class="text-[10px] font-bold tracking-wide text-indigo-300/80">{{ record.kind }}</p>
                                <h3 class="truncate text-sm font-black text-white" :title="record.title">
                                    {{ record.title }}
                                </h3>
                                <p class="mt-0.5 truncate text-xs text-zinc-500" :title="record.subtitle">
                                    {{ record.subtitle }}
                                </p>
                            </div>
                        </div>
                        <span
                            v-if="record.status"
                            class="shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-black"
                            :class="record.statusClass"
                        >
                            {{ record.status }}
                        </span>
                    </div>

                    <div v-if="record.progress !== null" class="space-y-1.5">
                        <div class="flex items-center justify-between text-[10px] font-bold text-zinc-500">
                            <span>نسبة الإنجاز</span>
                            <span class="text-emerald-300">{{ record.progress ?? 0 }}%</span>
                        </div>
                        <div
                            class="h-1.5 w-full overflow-hidden rounded-full bg-white/10"
                            role="progressbar"
                            :aria-valuenow="record.progress ?? 0"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            :aria-label="`نسبة إنجاز ${record.title}`"
                        >
                            <div
                                class="h-full rounded-full bg-gradient-to-l from-emerald-400 to-emerald-600"
                                :style="{ width: `${record.progress ?? 0}%` }"
                            ></div>
                        </div>
                    </div>

                    <dl
                        v-if="record.facts.length"
                        class="grid grid-cols-2 gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-3 text-[11px]"
                    >
                        <div v-for="fact in record.facts" :key="fact.label" class="min-w-0">
                            <dt class="text-zinc-500">{{ fact.label }}</dt>
                            <dd class="mt-0.5 truncate font-bold text-zinc-200" :title="fact.value">
                                {{ fact.value || '—' }}
                            </dd>
                        </div>
                    </dl>

                    <div class="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3">
                        <div class="flex min-w-0 items-center gap-2 text-[10px] font-bold text-zinc-600">
                            <span
                                v-if="record.reference"
                                class="rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-zinc-500"
                            >
                                {{ record.reference }}
                            </span>
                            <span>{{ record.date }}</span>
                        </div>
                        <div
                            v-if="record.actions.length"
                            class="flex flex-wrap items-center gap-2 text-[11px] font-bold"
                        >
                            <Link
                                v-for="action in record.actions"
                                :key="action.href"
                                :href="action.href"
                                class="rounded-lg border px-3 py-1.5 transition"
                                :class="actionClass(action.variant)"
                            >
                                {{ action.label }}
                            </Link>
                        </div>
                    </div>
                </article>
            </div>
        </template>
    </section>
</template>

<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

import type {
    AudioRow,
    BookRow,
    ManuscriptRow,
    StudioBookRow,
    StudioRow,
    StudioType,
    VersionRow,
    VideoRow,
} from '../../../composables/useAdminCockpit';

const props = defineProps<{
    studioType: StudioType;
    items: StudioRow[];
    versions: VersionRow[];
}>();

const searchQuery = ref('');

const labels: Record<StudioType, string> = {
    'studio-books': 'استوديو تحرير الكتب',
    'studio-manuscripts': 'استوديو المخطوطات',
    'studio-audios': 'استوديو الصوتيات',
    'studio-videos': 'استوديو المرئيات',
    versions: 'الإصدارات والنسخ المقارنة',
};

const descriptions: Record<StudioType, string> = {
    'studio-books': 'متابعة مسار التحرير، المقابلة، ونسبة الإنجاز في المصنفات النشطة.',
    'studio-manuscripts': 'منصة مقارنة اللوحات الخطية وتفريغ النصوص المسندة.',
    'studio-audios': 'تجزئة المسارات الصوتية وتوليد الشرائح وتفريغ النصوص.',
    'studio-videos': 'تقسيم المحاضرات والندوات المصورة وربط الفصول التفاعلية.',
    versions: 'مقارنة النسخ والمطابقة النصية وتتبع تاريخ التعديلات.',
};

const icons: Record<StudioType, string> = {
    'studio-books': '✍️',
    'studio-manuscripts': '📜',
    'studio-audios': '🎙️',
    'studio-videos': '🎬',
    versions: '🗂️',
};

const emptyTitles: Record<StudioType, string> = {
    'studio-books': 'لا توجد كتب قيد التحرير حالياً',
    'studio-manuscripts': 'لا توجد مخطوطات قيد المقابلة حالياً',
    'studio-audios': 'لا توجد جلسات صوتية قيد التقطيع حالياً',
    'studio-videos': 'لا توجد تسجيلات مرئية قيد التقطيع حالياً',
    versions: 'لا توجد إصدارات أو نسخ مقارنة حالياً',
};

const title = computed(() => labels[props.studioType]);
const description = computed(() => descriptions[props.studioType]);
const icon = computed(() => icons[props.studioType]);
const emptyTitle = computed(() => emptyTitles[props.studioType]);

const statusLabels: Record<string, string> = {
    draft: 'مسودة',
    transcribed: 'مفرّغ',
    verified: 'مطابق',
    revised: 'معدّل',
    curriculum: 'منهجي',
    scholarly: 'محكّم',
    published: 'منشور',
    typeset: 'مصفوف',
    collated: 'مقابل',
    edited: 'محقق',
};

const statusClasses: Record<string, string> = {
    draft: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
    transcribed: 'border-violet-500/20 bg-violet-500/10 text-violet-300',
    verified: 'border-cyan-500/20 bg-cyan-500/10 text-cyan-300',
    revised: 'border-blue-500/20 bg-blue-500/10 text-blue-300',
    curriculum: 'border-pink-500/20 bg-pink-500/10 text-pink-300',
    scholarly: 'border-purple-500/20 bg-purple-500/10 text-purple-300',
    published: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
    typeset: 'border-cyan-500/20 bg-cyan-500/10 text-cyan-300',
    collated: 'border-blue-500/20 bg-blue-500/10 text-blue-300',
    edited: 'border-purple-500/20 bg-purple-500/10 text-purple-300',
};

interface StatusChip {
    label: string;
    className: string;
}

function statusChip(status: string): StatusChip {
    return {
        label: statusLabels[status] ?? status,
        className: statusClasses[status] ?? 'border-white/10 bg-white/5 text-zinc-300',
    };
}

interface StudioFact {
    label: string;
    value: string;
}

interface StudioAction {
    label: string;
    href: string;
    variant: 'primary' | 'secondary';
}

interface StudioRecord {
    id: string;
    icon: string;
    kind: string;
    title: string;
    subtitle: string;
    status: string | null;
    statusClass: string;
    progress: number | null;
    facts: StudioFact[];
    reference: string | null;
    date: string;
    actions: StudioAction[];
}

function clampProgress(value: number): number {
    return Math.min(100, Math.max(0, Math.round(value)));
}

function studioBookRecord(row: StudioBookRow): StudioRecord {
    return {
        id: row.id,
        icon: '✍️',
        kind: 'محرر المصنف',
        title: row.title,
        subtitle: row.author,
        status: null,
        statusClass: '',
        progress: clampProgress(row.progress_percent),
        facts: [
            { label: 'العقدة الحالية', value: row.current_node },
            { label: 'المحقق', value: row.editor_name },
        ],
        reference: row.serial_number,
        date: row.updated_at_human,
        actions: [{ label: 'فتح المحرر', href: row.studio_url, variant: 'primary' }],
    };
}

function bookRecord(row: BookRow): StudioRecord {
    const chip = statusChip(row.status);

    return {
        id: row.id,
        icon: '📖',
        kind: 'مصنف',
        title: row.title,
        subtitle: row.author,
        status: chip.label,
        statusClass: chip.className,
        progress: null,
        facts: [{ label: 'ISBN', value: row.isbn }],
        reference: row.serial,
        date: row.created_at_human,
        actions: [
            { label: 'فتح المحرر', href: row.studio_url, variant: 'primary' },
            { label: 'تعديل', href: row.edit_url, variant: 'secondary' },
        ],
    };
}

function manuscriptRecord(row: ManuscriptRow): StudioRecord {
    const chip = statusChip(row.status);

    return {
        id: row.id,
        icon: '📜',
        kind: 'مخطوطة',
        title: row.title,
        subtitle: row.author,
        status: chip.label,
        statusClass: chip.className,
        progress: null,
        facts: [
            { label: 'الناسخ', value: row.copyist },
            { label: 'القرن', value: row.century },
            { label: 'الأبعاد', value: row.dimensions },
            { label: 'المكتبة المصدر', value: row.source_library },
            { label: 'رقم الرف', value: row.shelf_number },
        ],
        reference: row.serial,
        date: row.created_at_human,
        actions: [
            { label: 'متابعة التحقيق', href: row.studio_url, variant: 'primary' },
            { label: 'قراءة', href: row.reader_url, variant: 'secondary' },
            { label: 'تعديل', href: row.edit_url, variant: 'secondary' },
        ],
    };
}

function audioRecord(row: AudioRow): StudioRecord {
    const chip = statusChip(row.status);

    return {
        id: row.id,
        icon: '🎧',
        kind: 'تسجيل صوتي',
        title: row.title,
        subtitle: row.author,
        status: chip.label,
        statusClass: chip.className,
        progress: null,
        facts: [
            { label: 'المدة', value: row.duration },
            { label: 'الصيغة', value: row.format },
            { label: 'معدل البت', value: row.bitrate },
            { label: 'تردد العينات', value: row.sample_rate },
            { label: 'الحجم', value: row.file_size },
        ],
        reference: row.serial,
        date: row.created_at_human,
        actions: [
            { label: 'فتح المحرر', href: row.studio_url, variant: 'primary' },
            { label: 'الاستماع', href: row.player_url, variant: 'secondary' },
            { label: 'تعديل', href: row.edit_url, variant: 'secondary' },
        ],
    };
}

function videoRecord(row: VideoRow): StudioRecord {
    const chip = statusChip(row.status);

    return {
        id: row.id,
        icon: '🎬',
        kind: 'تسجيل مرئي',
        title: row.title,
        subtitle: row.author,
        status: chip.label,
        statusClass: chip.className,
        progress: null,
        facts: [
            { label: 'المدة', value: row.duration },
            { label: 'الصيغة', value: row.format },
            { label: 'الحجم', value: row.file_size },
        ],
        reference: row.serial,
        date: row.created_at_human,
        actions: [
            { label: 'فتح المحرر', href: row.studio_url, variant: 'primary' },
            { label: 'المشاهدة', href: row.player_url, variant: 'secondary' },
            { label: 'تعديل', href: row.edit_url, variant: 'secondary' },
        ],
    };
}

function toRecord(row: StudioRow): StudioRecord | null {
    if ('progress_percent' in row) return studioBookRecord(row);
    if ('isbn' in row) return bookRecord(row);
    if ('shelf_number' in row) return manuscriptRecord(row);
    if ('bitrate' in row) return audioRecord(row);
    if ('duration' in row) return videoRecord(row);

    return null;
}

const records = computed<StudioRecord[]>(() =>
    props.items.map(toRecord).filter((record): record is StudioRecord => record !== null),
);

function isVersionRow(row: StudioRow): row is VersionRow {
    return 'edition_number' in row;
}

const versionRows = computed<VersionRow[]>(() =>
    props.versions.length > 0 ? props.versions : props.items.filter(isVersionRow),
);

function filterRecords(rows: StudioRecord[], rawQuery: string): StudioRecord[] {
    const query = rawQuery.trim().toLowerCase();
    if (!query) return rows;

    return rows.filter((row) =>
        [
            row.title,
            row.subtitle,
            row.status ?? '',
            row.reference ?? '',
            row.date,
            ...row.facts.map((fact) => fact.value),
        ]
            .join(' ')
            .toLowerCase()
            .includes(query),
    );
}

function filterVersions(rows: VersionRow[], rawQuery: string): VersionRow[] {
    const query = rawQuery.trim().toLowerCase();
    if (!query) return rows;

    return rows.filter((row) =>
        [
            row.title,
            row.versionable_title,
            row.versionable_type,
            row.versionable_slug,
            row.publisher_name,
            row.format,
            row.created_at_human,
        ]
            .join(' ')
            .toLowerCase()
            .includes(query),
    );
}

const activeRecords = computed(() => filterRecords(records.value, searchQuery.value));
const activeVersions = computed(() => filterVersions(versionRows.value, searchQuery.value));

const totalCount = computed(() => (props.studioType === 'versions' ? versionRows.value.length : records.value.length));
const activeCount = computed(() =>
    props.studioType === 'versions' ? activeVersions.value.length : activeRecords.value.length,
);

function versionableTypeLabel(type: string): string {
    const labels: Record<string, string> = {
        book: 'كتاب',
        manuscript: 'مخطوطة',
        audio: 'صوتي',
        video: 'مرئي',
    };

    return labels[type] ?? type;
}

function actionClass(variant: StudioAction['variant']): string {
    return variant === 'primary'
        ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20'
        : 'border-white/10 text-zinc-300 hover:border-white/30 hover:text-white';
}
</script>
