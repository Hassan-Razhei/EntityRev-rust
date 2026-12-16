<template>
    <section class="space-y-5">
        <header class="relative overflow-hidden rounded-3xl border border-sky-500/20 bg-[#0d0d10] p-6 sm:p-7">
            <div
                class="pointer-events-none absolute -left-24 -top-28 h-64 w-64 rounded-full bg-sky-500/10 blur-3xl"
                aria-hidden="true"
            />

            <div class="relative flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0">
                    <p class="flex items-center gap-2 text-[11px] font-extrabold text-sky-300">
                        <span class="h-1.5 w-1.5 rounded-full bg-sky-400" aria-hidden="true" />
                        الأشخاص / {{ title }}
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
                        class="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs font-black text-sky-300 transition hover:bg-sky-500/20"
                    >
                        + {{ createLabels[peopleType] }}
                    </Link>
                </div>
            </div>
        </header>

        <div class="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <label class="flex items-center gap-1.5 text-[10px] font-extrabold text-zinc-500">
                الترتيب
                <select
                    :value="currentSort"
                    class="rounded-lg border border-white/10 bg-[#0d0d10] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 outline-none transition focus:border-sky-500/40"
                    @change="onSortChange"
                >
                    <option value="">الافتراضي</option>
                    <option v-for="option in sortOptions" :key="option.sort" :value="option.sort">
                        {{ option.label }}
                    </option>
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

            <span class="ms-auto text-[10px] font-bold text-zinc-500">
                عرض {{ meta.from ?? 0 }}–{{ meta.to ?? 0 }} من {{ meta.total.toLocaleString() }}
            </span>
        </div>

        <div v-if="cards.length > 0" class="grid gap-3 xl:grid-cols-2">
            <article
                v-for="card in cards"
                :key="card.id"
                class="flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-sky-500/25 hover:bg-white/[0.045]"
            >
                <div class="flex items-start gap-3">
                    <span
                        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-sky-500/20 bg-sky-500/10 text-sm font-black text-sky-300"
                    >
                        {{ card.name.trim().charAt(0) || '؟' }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-2">
                            <h3 class="truncate text-sm font-black text-white">{{ card.name }}</h3>
                            <span
                                class="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-zinc-500"
                                dir="ltr"
                            >
                                {{ card.serial }}
                            </span>
                            <span
                                v-if="card.badge"
                                class="rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-extrabold text-sky-300"
                            >
                                {{ card.badge }}
                            </span>
                        </div>
                        <p class="mt-0.5 truncate text-[11px] font-bold text-zinc-500">{{ card.subtitle }}</p>
                    </div>
                    <span
                        class="shrink-0 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-extrabold text-zinc-400"
                    >
                        {{ card.metric }}
                    </span>
                </div>

                <p v-if="card.description" class="mt-3 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                    {{ card.description }}
                </p>

                <div class="mt-3 flex flex-wrap gap-1.5">
                    <span
                        v-for="chip in card.chips"
                        :key="chip.label"
                        class="inline-flex items-center gap-1 rounded-lg border border-white/5 bg-black/20 px-2 py-1 text-[10px] font-bold"
                    >
                        <span class="text-zinc-600">{{ chip.label }}</span>
                        <span class="text-zinc-300">{{ chip.value }}</span>
                    </span>
                </div>

                <div class="mt-3 flex items-center justify-between gap-2 border-t border-white/5 pt-3">
                    <span class="truncate text-[10px] font-bold text-zinc-600" dir="ltr">{{ card.slug }}</span>
                    <div class="flex items-center gap-1.5 text-[11px] font-bold">
                        <Link
                            :href="card.profileUrl"
                            class="rounded-lg border border-white/10 px-2.5 py-1 text-zinc-300 transition hover:border-white/25 hover:text-white"
                        >
                            الملف
                        </Link>
                        <Link
                            :href="card.editUrl"
                            class="rounded-lg border border-sky-500/20 px-2.5 py-1 text-sky-300 transition hover:border-sky-500/40"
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
                    <path
                        d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 100 8 4 4 0 000-8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"
                    />
                </svg>
            </span>
            <p class="mt-3 text-lg font-black text-zinc-300">
                {{ filters.search ? 'لا توجد نتائج مطابقة' : `لا يوجد ${title} بعد` }}
            </p>
            <p class="mt-1 text-xs text-zinc-500">
                {{
                    filters.search
                        ? 'جرّب مصطلح بحث آخر أو أزل البحث للعودة إلى القائمة الكاملة.'
                        : 'ابدأ بإضافة أول سجل إلى هذا القطاع.'
                }}
            </p>
            <div class="mt-5 flex flex-wrap items-center justify-center gap-2">
                <button
                    v-if="filters.search"
                    type="button"
                    class="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-zinc-300 transition hover:border-white/25 hover:text-white"
                    @click="navigate({ search: null, page: 1 })"
                >
                    مسح البحث
                </button>
                <Link
                    :href="createUrl"
                    class="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs font-black text-sky-300 transition hover:bg-sky-500/20"
                >
                    + {{ createLabels[peopleType] }}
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
                    class="rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[11px] font-black text-sky-300"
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
    type AuthorRow,
    type CockpitFilters,
    type CockpitStats,
    type PeopleType,
    type PersonRow,
    type PublisherRow,
} from '../../../composables/useAdminCockpit';

const props = defineProps<{
    peopleType: PeopleType;
    items: AssetPage<PersonRow> | null;
    stats: CockpitStats;
    createUrl: string;
    filters: CockpitFilters;
}>();

const inertiaPage = usePage();

const labels: Record<PeopleType, string> = {
    authors: 'المؤلفون',
    publishers: 'الناشرون',
};

const subtitles: Record<PeopleType, string> = {
    authors: 'الأعلام والمؤلفون وتراجمهم الاستنادية',
    publishers: 'دور النشر والمؤسسات التراثية المعتمدة',
};

const createLabels: Record<PeopleType, string> = {
    authors: 'إضافة مؤلف',
    publishers: 'إضافة ناشر',
};

const title = computed(() => labels[props.peopleType]);
const subtitle = computed(() => subtitles[props.peopleType]);
const rows = computed(() => rowsOf(props.items));
const meta = computed(() => metaOf(props.items));
const total = computed(() => props.stats[props.peopleType] ?? meta.value.total);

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

const sortOptions = computed(() =>
    props.peopleType === 'authors'
        ? [
              { label: 'الأحدث أولاً', sort: 'الأحدث', direction: 'desc' },
              { label: 'الأقدم أولاً', sort: 'الأقدم', direction: 'asc' },
              { label: 'أبجدياً', sort: 'أبجدياً', direction: 'asc' },
              { label: 'الأكثر كتباً', sort: 'الكتب', direction: 'desc' },
          ]
        : [
              { label: 'الأحدث أولاً', sort: 'الأحدث', direction: 'desc' },
              { label: 'الأقدم أولاً', sort: 'الأقدم', direction: 'asc' },
              { label: 'أبجدياً', sort: 'أبجدياً', direction: 'asc' },
          ],
);

const currentSort = computed(() => sortOptions.value.find((option) => option.sort === props.filters.sort)?.sort ?? '');

function onSortChange(event: Event): void {
    const option = sortOptions.value.find((candidate) => candidate.sort === (event.target as HTMLSelectElement).value);

    navigate({ sort: option?.sort ?? null, direction: option?.direction ?? null, page: 1 });
}

const pages = computed<number[]>(() => {
    const last = Math.max(1, meta.value.last_page);
    const current = Math.min(Math.max(1, meta.value.current_page), last);

    if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1);

    const window = [1, current - 1, current, current + 1, last];

    return [...new Set(window.filter((pageNumber) => pageNumber >= 1 && pageNumber <= last))].sort((a, b) => a - b);
});

interface PersonChip {
    label: string;
    value: string;
}

interface PersonCard {
    id: string;
    name: string;
    serial: string;
    slug: string;
    subtitle: string;
    badge: string | null;
    metric: string;
    description: string;
    chips: PersonChip[];
    profileUrl: string;
    editUrl: string;
}

const cards = computed<PersonCard[]>(() => {
    if (props.peopleType === 'publishers') {
        return rows.value.map((row) => {
            const publisher = row as PublisherRow;

            return {
                id: publisher.id,
                name: publisher.name,
                serial: publisher.serial,
                slug: publisher.slug,
                subtitle: publisher.status,
                badge: null,
                metric: publisher.publications_count,
                description: publisher.description,
                chips: [
                    { label: 'الدولة', value: publisher.country },
                    { label: 'التأسيس', value: publisher.established_year },
                ],
                profileUrl: publisher.profile_url,
                editUrl: publisher.edit_url,
            };
        });
    }

    return rows.value.map((row) => {
        const author = row as AuthorRow;

        return {
            id: author.id,
            name: author.name,
            serial: author.serial,
            slug: author.slug,
            subtitle: author.tag,
            badge: author.century_lived,
            metric: author.works_count,
            description: author.bio,
            chips: [
                { label: 'العصر', value: author.lifespan },
                { label: 'المذهب', value: author.madhab },
                { label: 'الموطن', value: author.original_region },
            ],
            profileUrl: author.profile_url,
            editUrl: author.edit_url,
        };
    });
});
</script>
