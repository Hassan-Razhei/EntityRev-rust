<template>
    <section class="space-y-5">
        <header class="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-[#0d0d10] p-6 sm:p-7">
            <div
                class="pointer-events-none absolute -left-24 -top-28 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl"
                aria-hidden="true"
            />

            <div class="relative flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0">
                    <p class="flex items-center gap-2 text-[11px] font-extrabold text-emerald-300">
                        <span class="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                        المكتبة / {{ title }}
                    </p>
                    <h2 class="mt-2 text-2xl font-black text-white sm:text-3xl">{{ title }}</h2>
                    <p class="mt-1 max-w-2xl text-sm leading-relaxed text-zinc-400">{{ subtitle }}</p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <span
                        class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-extrabold text-zinc-300"
                    >
                        {{ total.toLocaleString() }} سجلاً
                    </span>
                    <Link
                        :href="createUrl"
                        class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-black text-emerald-300 transition hover:bg-emerald-500/20"
                    >
                        + {{ createLabels[libraryType] }}
                    </Link>
                </div>
            </div>
        </header>

        <div class="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div class="flex flex-wrap items-center gap-1.5">
                <button
                    type="button"
                    class="rounded-full border px-3 py-1 text-[11px] font-extrabold transition"
                    :class="
                        activeStatus === null
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-white/10 bg-white/5 text-zinc-400 hover:text-white'
                    "
                    @click="filterByStatus(null)"
                >
                    الكل
                    <span class="tabular-nums opacity-70">{{ total.toLocaleString() }}</span>
                </button>
                <button
                    v-for="status in statuses"
                    :key="status"
                    type="button"
                    class="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-extrabold transition"
                    :class="activeStatus === status ? '' : 'border-white/10 bg-white/5 text-zinc-400 hover:text-white'"
                    :style="activeStatus === status ? statusStyle(status) : undefined"
                    @click="filterByStatus(status)"
                >
                    {{ statusLabel(status) }}
                    <span v-if="statusCount(status) !== null" class="tabular-nums opacity-70">
                        {{ statusCount(status) }}
                    </span>
                </button>
            </div>

            <div class="flex flex-wrap items-center gap-2 border-t border-white/5 pt-3">
                <label class="flex items-center gap-1.5 text-[10px] font-extrabold text-zinc-500">
                    التصنيف
                    <select
                        :value="filters.category ?? ''"
                        class="rounded-lg border border-white/10 bg-[#0d0d10] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 outline-none transition focus:border-emerald-500/40"
                        @change="onCategoryChange"
                    >
                        <option value="">كل التصنيفات</option>
                        <option v-for="category in categories" :key="category.id" :value="category.id">
                            {{ categoryOptionLabel(category) }}
                        </option>
                    </select>
                </label>

                <label class="flex items-center gap-1.5 text-[10px] font-extrabold text-zinc-500">
                    الترتيب
                    <select
                        :value="currentSort"
                        class="rounded-lg border border-white/10 bg-[#0d0d10] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 outline-none transition focus:border-emerald-500/40"
                        @change="onSortChange"
                    >
                        <option value="">الافتراضي</option>
                        <option v-for="option in sortOptions" :key="option.sort" :value="option.sort">
                            {{ option.label }}
                        </option>
                    </select>
                </label>

                <label class="flex items-center gap-1.5 text-[10px] font-extrabold text-zinc-500">
                    لكل صفحة
                    <select
                        :value="filters.per_page"
                        class="rounded-lg border border-white/10 bg-[#0d0d10] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 outline-none transition focus:border-emerald-500/40"
                        @change="onPerPageChange"
                    >
                        <option v-for="size in [25, 50, 100]" :key="size" :value="size">{{ size }}</option>
                    </select>
                </label>

                <span
                    v-if="filters.search"
                    class="inline-flex items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-[10px] font-extrabold text-sky-300"
                >
                    بحث: {{ filters.search }}
                    <button
                        type="button"
                        class="text-sky-300/70 transition hover:text-white"
                        title="إزالة البحث"
                        @click="navigate({ search: null, page: 1 })"
                    >
                        ×
                    </button>
                </span>

                <button
                    v-if="hasFilters"
                    type="button"
                    class="ms-auto rounded-lg border border-white/10 px-2.5 py-1 text-[10px] font-extrabold text-zinc-400 transition hover:border-white/25 hover:text-white"
                    @click="clearFilters"
                >
                    مسح الفلاتر
                </button>
            </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-zinc-500">
            <p>
                عرض <span class="text-zinc-300">{{ meta.from ?? 0 }}</span>–
                <span class="text-zinc-300">{{ meta.to ?? 0 }}</span> من
                <span class="text-zinc-300">{{ meta.total.toLocaleString() }}</span>
            </p>
            <p>الصفحة {{ meta.current_page }} / {{ meta.last_page }}</p>
        </div>

        <div v-if="rows.length > 0" class="space-y-3">
            <article
                v-for="row in rows"
                :key="row.id"
                class="group rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-emerald-500/25 hover:bg-white/[0.045] sm:p-5"
            >
                <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="flex min-w-0 items-start gap-3">
                        <span
                            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-sm font-black text-emerald-300"
                        >
                            {{ row.title.trim().charAt(0) || '#' }}
                        </span>
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2">
                                <h3 class="truncate text-sm font-black text-white sm:text-base">{{ row.title }}</h3>
                                <span
                                    class="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-zinc-500"
                                    dir="ltr"
                                >
                                    {{ row.serial }}
                                </span>
                                <span
                                    class="rounded-full border px-2 py-0.5 text-[10px] font-extrabold"
                                    :style="statusStyle(row.status)"
                                >
                                    {{ statusLabel(row.status) }}
                                </span>
                            </div>
                            <p class="mt-1 truncate text-xs font-bold text-zinc-500">{{ rowSubtitle(row) }}</p>
                        </div>
                    </div>
                    <span class="text-[10px] font-bold text-zinc-600">{{ row.created_at_human }}</span>
                </div>

                <p class="mt-3 line-clamp-2 text-xs leading-relaxed text-zinc-400">{{ row.description }}</p>

                <dl class="mt-3 flex flex-wrap gap-1.5">
                    <span
                        v-for="detail in rowDetails(row)"
                        :key="detail.label"
                        class="inline-flex items-center gap-1 rounded-lg border border-white/5 bg-black/20 px-2 py-1 text-[10px] font-bold"
                    >
                        <dt class="text-zinc-600">{{ detail.label }}</dt>
                        <dd class="text-zinc-300">{{ detail.value }}</dd>
                    </span>
                </dl>

                <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3">
                    <span class="flex items-center gap-1.5 text-[10px] font-bold text-zinc-600">
                        <span class="h-1.5 w-1.5 rounded-full bg-emerald-500/60" aria-hidden="true" />
                        <span dir="ltr">{{ row.slug }}</span>
                    </span>
                    <div class="flex items-center gap-1.5 text-[11px] font-bold">
                        <Link
                            :href="viewUrl(row)"
                            class="rounded-lg border border-white/10 px-2.5 py-1 text-zinc-300 transition hover:border-white/25 hover:text-white"
                        >
                            {{ viewLabel }}
                        </Link>
                        <Link
                            :href="row.studio_url"
                            class="rounded-lg border border-sky-500/20 px-2.5 py-1 text-sky-300 transition hover:border-sky-500/40"
                        >
                            الاستوديو
                        </Link>
                        <Link
                            :href="row.edit_url"
                            class="rounded-lg border border-emerald-500/20 px-2.5 py-1 text-emerald-300 transition hover:border-emerald-500/40"
                        >
                            تعديل
                        </Link>
                    </div>
                </div>
            </article>
        </div>

        <div v-else class="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-16 text-center">
            <span
                class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-zinc-500"
            >
                <svg
                    class="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.8"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2zM3 7l9 6 9-6" />
                </svg>
            </span>
            <p class="mt-3 text-lg font-black text-zinc-300">
                {{ hasFilters ? 'لا توجد نتائج مطابقة' : `لا توجد ${title} بعد` }}
            </p>
            <p class="mt-1 text-xs text-zinc-500">
                {{
                    hasFilters
                        ? 'جرّب تغيير الفلاتر أو إزالة البحث للعودة إلى القائمة الكاملة.'
                        : 'ابدأ بإضافة أول سجل إلى هذه الخزانة.'
                }}
            </p>
            <div class="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                    v-if="hasFilters"
                    type="button"
                    class="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-zinc-300 transition hover:border-white/25 hover:text-white"
                    @click="clearFilters"
                >
                    مسح الفلاتر
                </button>
                <Link
                    :href="createUrl"
                    class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-black text-emerald-300 transition hover:bg-emerald-500/20"
                >
                    + {{ createLabels[libraryType] }}
                </Link>
            </div>
        </div>

        <nav
            v-if="meta.last_page > 1"
            class="flex flex-wrap items-center justify-center gap-1.5"
            aria-label="ترقيم الصفحات"
        >
            <Link
                v-if="meta.current_page > 1"
                :href="localHref({ page: meta.current_page - 1 })"
                preserve-scroll
                class="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-bold text-zinc-400 transition hover:border-white/25 hover:text-white"
            >
                السابق
            </Link>
            <span v-else class="rounded-lg border border-white/5 px-3 py-1.5 text-[11px] font-bold text-zinc-600">
                السابق
            </span>

            <template v-for="(pageNumber, index) in pages" :key="pageNumber">
                <span
                    v-if="index > 0 && pageNumber - pages[index - 1] > 1"
                    class="px-1 text-[11px] font-bold text-zinc-600"
                >
                    …
                </span>
                <span
                    v-if="pageNumber === meta.current_page"
                    class="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-black text-emerald-300"
                    aria-current="page"
                >
                    {{ pageNumber }}
                </span>
                <Link
                    v-else
                    :href="localHref({ page: pageNumber })"
                    preserve-scroll
                    class="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-bold text-zinc-400 transition hover:border-white/25 hover:text-white"
                >
                    {{ pageNumber }}
                </Link>
            </template>

            <Link
                v-if="meta.current_page < meta.last_page"
                :href="localHref({ page: meta.current_page + 1 })"
                preserve-scroll
                class="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-bold text-zinc-400 transition hover:border-white/25 hover:text-white"
            >
                التالي
            </Link>
            <span v-else class="rounded-lg border border-white/5 px-3 py-1.5 text-[11px] font-bold text-zinc-600">
                التالي
            </span>
        </nav>
    </section>
</template>

<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

import {
    metaOf,
    rowsOf,
    type AssetPage,
    type AssetStatuses,
    type AudioRow,
    type BookRow,
    type CategoryRow,
    type CockpitFilters,
    type CockpitStats,
    type LibraryRow,
    type LibraryType,
    type ManuscriptRow,
    type StatusMeta,
    type VideoRow,
} from '../../../composables/useAdminCockpit';

const props = defineProps<{
    libraryType: LibraryType;
    items: AssetPage<LibraryRow> | LibraryRow[] | null;
    stats: CockpitStats;
    statusMeta: StatusMeta;
    assetStatuses: AssetStatuses;
    categories: CategoryRow[];
    createUrl: string;
    filters: CockpitFilters;
}>();

const inertiaPage = usePage();

const labels: Record<LibraryType, string> = {
    books: 'الكتب',
    manuscripts: 'المخطوطات',
    audios: 'الصوتيات',
    videos: 'المرئيات',
};

const subtitles: Record<LibraryType, string> = {
    books: 'إدارة الأوعية الببليوغرافية وبياناتها الوصفية',
    manuscripts: 'خزانة المخطوطات النادرة وبيانات النسخ',
    audios: 'التسجيلات الصوتية وبيانات جودتها',
    videos: 'المرئيات والندوات المصورة',
};

const createLabels: Record<LibraryType, string> = {
    books: 'إضافة كتاب',
    manuscripts: 'إضافة مخطوطة',
    audios: 'إضافة تسجيل صوتي',
    videos: 'إضافة تسجيل مرئي',
};

const title = computed(() => labels[props.libraryType]);
const subtitle = computed(() => subtitles[props.libraryType]);
const rows = computed(() => rowsOf(props.items));
const meta = computed(() => metaOf(props.items));
const statuses = computed(() => props.assetStatuses[props.libraryType] ?? []);
const total = computed(() => props.stats[props.libraryType] ?? meta.value.total);
const activeStatus = computed(() => props.filters.status);
const viewLabel = computed(() =>
    props.libraryType === 'books' || props.libraryType === 'manuscripts' ? 'قراءة' : 'تشغيل',
);

const hasFilters = computed(() =>
    Boolean(props.filters.status || props.filters.search || props.filters.sort || props.filters.category),
);

/** A local URL that keeps the shared query string and the cockpit hash intact. */
function localHref(overrides: Record<string, string | number | null>): string {
    const [pathAndQuery, hash = ''] = inertiaPage.url.split('#');
    const [path, query = ''] = pathAndQuery.split('?');
    const params = new URLSearchParams(query);

    for (const [key, value] of Object.entries(overrides)) {
        if (value === null || value === '') params.delete(key);
        else params.set(key, String(value));
    }

    const queryString = params.toString();

    return `${path}${queryString ? `?${queryString}` : ''}${hash ? `#${hash}` : ''}`;
}

function navigate(overrides: Record<string, string | number | null>): void {
    router.get(localHref(overrides), {}, { preserveState: true, preserveScroll: true, replace: true });
}

function filterByStatus(status: string | null): void {
    navigate({ status, page: 1 });
}

function statusCount(status: string): number | null {
    return props.stats[`${props.libraryType}_${status}`] ?? null;
}

function statusLabel(status: string): string {
    return props.statusMeta[status]?.label ?? status;
}

function statusStyle(status: string): Record<string, string> {
    const color = props.statusMeta[status]?.color ?? '#71717a';

    return { color, backgroundColor: `${color}1a`, borderColor: `${color}33` };
}

function onCategoryChange(event: Event): void {
    navigate({ category: (event.target as HTMLSelectElement).value || null, page: 1 });
}

/** `books_count` only counts books, so it is shown on the books list alone. */
function categoryOptionLabel(category: CategoryRow): string {
    return props.libraryType === 'books' ? `${category.name} (${category.books_count})` : category.name;
}

const sortOptions = [
    { label: 'الأحدث أولاً', sort: 'الأحدث', direction: 'desc' },
    { label: 'الأقدم أولاً', sort: 'الأقدم', direction: 'asc' },
    { label: 'أبجدياً', sort: 'أبجدياً', direction: 'asc' },
];

const currentSort = computed(() => sortOptions.find((option) => option.sort === props.filters.sort)?.sort ?? '');

function onSortChange(event: Event): void {
    const option = sortOptions.find((candidate) => candidate.sort === (event.target as HTMLSelectElement).value);

    navigate({ sort: option?.sort ?? null, direction: option?.direction ?? null, page: 1 });
}

function onPerPageChange(event: Event): void {
    navigate({ per_page: (event.target as HTMLSelectElement).value, page: 1 });
}

function clearFilters(): void {
    navigate({ status: null, search: null, sort: null, direction: null, category: null, page: 1 });
}

const pages = computed<number[]>(() => {
    const last = Math.max(1, meta.value.last_page);
    const current = Math.min(Math.max(1, meta.value.current_page), last);

    if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1);

    const window = [1, current - 1, current, current + 1, last];

    return [...new Set(window.filter((pageNumber) => pageNumber >= 1 && pageNumber <= last))].sort((a, b) => a - b);
});

interface Detail {
    label: string;
    value: string;
}

/** The real, type-specific fields of a library row. */
function rowDetails(row: LibraryRow): Detail[] {
    const details: Detail[] = [];

    switch (props.libraryType) {
        case 'books': {
            const book = row as BookRow;
            details.push(
                { label: 'ISBN', value: book.isbn },
                { label: 'الغلاف', value: book.has_cover ? 'متوفر' : 'غير متوفر' },
                { label: 'الملف', value: book.has_file ? 'متوفر' : 'غير متوفر' },
            );
            break;
        }
        case 'manuscripts': {
            const manuscript = row as ManuscriptRow;
            details.push(
                { label: 'الرمز', value: manuscript.code },
                { label: 'القرن', value: manuscript.century },
                { label: 'تاريخ النسخ', value: manuscript.copy_date },
                { label: 'الأبعاد', value: manuscript.dimensions },
                { label: 'الأسطر', value: manuscript.lines_count },
                { label: 'المصدر', value: manuscript.source_library },
                { label: 'رقم الحفظ', value: manuscript.shelf_number },
                { label: 'الحالة المادية', value: manuscript.condition },
                { label: 'الملفات', value: manuscript.files },
            );
            break;
        }
        case 'audios': {
            const audio = row as AudioRow;
            details.push(
                { label: 'المدة', value: audio.duration },
                { label: 'الصيغة', value: audio.format },
                { label: 'الجودة', value: audio.bitrate },
                { label: 'التردد', value: audio.sample_rate },
                { label: 'الحجم', value: audio.file_size },
            );
            break;
        }
        case 'videos': {
            const video = row as VideoRow;
            details.push(
                { label: 'المدة', value: video.duration },
                { label: 'الصيغة', value: video.format },
                { label: 'الحجم', value: video.file_size },
            );
            break;
        }
    }

    return details.filter((detail) => detail.value && detail.value !== '—');
}

function rowSubtitle(row: LibraryRow): string {
    const manuscript = props.libraryType === 'manuscripts' ? (row as ManuscriptRow) : null;
    const original = manuscript && manuscript.original_title !== manuscript.title ? manuscript.original_title : '';

    return [row.author, original].filter(Boolean).join(' · ');
}

function viewUrl(row: LibraryRow): string {
    return 'reader_url' in row ? row.reader_url : row.player_url;
}
</script>
