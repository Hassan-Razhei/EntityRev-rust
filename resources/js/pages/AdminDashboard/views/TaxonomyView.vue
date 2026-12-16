<template>
    <section class="space-y-5" aria-labelledby="taxonomy-heading">
        <header
            class="relative overflow-hidden rounded-2xl border border-purple-500/20 bg-gradient-to-l from-purple-500/10 via-[#121216] to-[#0d0d10] p-6"
        >
            <div
                class="pointer-events-none absolute -left-24 -top-24 h-56 w-56 rounded-full bg-purple-500/10 blur-3xl"
                aria-hidden="true"
            ></div>

            <div class="relative flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0">
                    <p class="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-purple-300">
                        <span>التنظيم</span>
                        <span class="text-purple-300/40" aria-hidden="true">/</span>
                        <span>{{ title }}</span>
                    </p>
                    <h2 id="taxonomy-heading" class="mt-1 flex items-center gap-2 text-2xl font-black text-white">
                        <span aria-hidden="true">{{ icon }}</span>
                        <span>{{ title }}</span>
                    </h2>
                    <p class="mt-1 max-w-2xl text-sm leading-6 text-zinc-400">{{ description }}</p>
                </div>

                <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-zinc-300">
                        العناصر: {{ items.length.toLocaleString() }}
                    </span>
                    <span class="rounded-full border border-purple-500/20 bg-purple-500/10 px-3 py-1 text-purple-200">
                        {{ summary.label }}: {{ summary.value.toLocaleString() }}
                    </span>
                </div>
            </div>
        </header>

        <div
            class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3"
        >
            <div class="relative w-full sm:max-w-sm">
                <label for="taxonomy-search" class="sr-only">بحث في {{ title }}</label>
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
                    id="taxonomy-search"
                    v-model="searchQuery"
                    type="search"
                    :placeholder="`بحث في ${title}...`"
                    class="w-full rounded-xl border border-white/10 bg-black/25 py-2 pe-9 ps-10 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-purple-500/40 focus:ring-2 focus:ring-purple-500/20 [&::-webkit-search-cancel-button]:appearance-none"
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
                {{ visibleCount.toLocaleString() }} من {{ items.length.toLocaleString() }} عنصر
            </p>
        </div>

        <div
            v-if="visibleCount === 0"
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
                        : 'سيظهر هنا كل ما يُضاف إلى هذا الفهرس من قاعدة البيانات.'
                }}
            </p>
            <button
                v-if="searchQuery.trim()"
                type="button"
                class="mt-4 rounded-xl border border-purple-500/30 bg-purple-500/10 px-4 py-2 text-xs font-bold text-purple-200 transition hover:bg-purple-500/20"
                @click="searchQuery = ''"
            >
                مسح البحث
            </button>
        </div>

        <template v-else>
            <!-- Collections: curated dossier cards -->
            <div v-if="taxonomyType === 'collections'" class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <article
                    v-for="row in collectionRows"
                    :key="row.id"
                    class="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0d0d10] p-5 transition hover:border-purple-500/30 hover:bg-white/[0.04]"
                >
                    <div class="flex items-start justify-between gap-3">
                        <div class="flex min-w-0 items-start gap-3">
                            <span
                                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-500/20 bg-purple-500/10 text-lg"
                                aria-hidden="true"
                            >
                                📦
                            </span>
                            <div class="min-w-0">
                                <h3 class="truncate text-sm font-black text-white" :title="row.name">{{ row.name }}</h3>
                                <p class="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">{{ row.description }}</p>
                            </div>
                        </div>
                        <span
                            class="shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-black"
                            :class="
                                row.is_public
                                    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                                    : 'border-amber-500/20 bg-amber-500/10 text-amber-300'
                            "
                        >
                            {{ row.is_public ? 'عامة' : 'خاصة' }}
                        </span>
                    </div>

                    <dl class="grid grid-cols-2 gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-3 text-[11px]">
                        <div class="min-w-0">
                            <dt class="text-zinc-500">الأصول المربوطة</dt>
                            <dd class="mt-0.5 font-black text-purple-200">
                                {{ row.entities_count.toLocaleString() }} أصل
                            </dd>
                        </div>
                        <div class="min-w-0">
                            <dt class="text-zinc-500">المشرف</dt>
                            <dd class="mt-0.5 truncate font-bold text-zinc-200" :title="row.user_name">
                                {{ row.user_name }}
                            </dd>
                        </div>
                    </dl>

                    <div class="mt-auto flex items-center justify-between gap-2 border-t border-white/5 pt-3">
                        <span class="text-[10px] font-bold text-zinc-600">{{ row.created_at_human }}</span>
                        <div class="flex items-center gap-2 text-[11px] font-bold">
                            <Link
                                :href="row.show_url"
                                class="rounded-lg border border-white/10 px-3 py-1.5 text-zinc-300 transition hover:border-white/30 hover:text-white"
                            >
                                استعراض
                            </Link>
                            <Link
                                :href="row.edit_url"
                                class="rounded-lg border border-purple-500/20 px-3 py-1.5 text-purple-300 transition hover:border-purple-500/50 hover:text-purple-200"
                            >
                                تعديل
                            </Link>
                        </div>
                    </div>
                </article>
            </div>

            <!-- Series: volume sequence cards -->
            <div v-else-if="taxonomyType === 'series'" class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <article
                    v-for="row in seriesRows"
                    :key="row.id"
                    class="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0d0d10] p-5 transition hover:border-purple-500/30 hover:bg-white/[0.04]"
                >
                    <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                            <p class="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
                                <span
                                    class="rounded-md border border-purple-500/20 bg-purple-500/10 px-1.5 py-0.5 text-purple-300"
                                >
                                    الترتيب #{{ row.order_column }}
                                </span>
                                <span class="font-bold text-zinc-600">{{ row.created_at_human }}</span>
                            </p>
                            <h3 class="mt-2 truncate text-sm font-black text-white" :title="row.title">
                                {{ row.title }}
                            </h3>
                            <p class="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">{{ row.description }}</p>
                        </div>
                        <span
                            class="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-black text-zinc-300"
                        >
                            {{ row.books_count.toLocaleString() }} مصنف
                        </span>
                    </div>

                    <div>
                        <div class="mb-1 flex items-center justify-between text-[10px] font-bold text-zinc-500">
                            <span>كثافة المصنفات في السلسلة</span>
                            <span class="text-purple-200">{{ row.books_count.toLocaleString() }}</span>
                        </div>
                        <div class="h-1.5 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                            <div
                                class="h-full rounded-full bg-gradient-to-l from-purple-500 to-indigo-500"
                                :style="{ width: `${seriesWidth(row.books_count)}%` }"
                            ></div>
                        </div>
                    </div>

                    <div class="mt-auto flex items-center justify-between gap-2 border-t border-white/5 pt-3">
                        <span class="text-[10px] font-bold text-zinc-600">سلسلة علمية</span>
                        <div class="flex items-center gap-2 text-[11px] font-bold">
                            <Link
                                :href="row.show_url"
                                class="rounded-lg border border-white/10 px-3 py-1.5 text-zinc-300 transition hover:border-white/30 hover:text-white"
                            >
                                استعراض
                            </Link>
                            <Link
                                :href="row.edit_url"
                                class="rounded-lg border border-purple-500/20 px-3 py-1.5 text-purple-300 transition hover:border-purple-500/50 hover:text-purple-200"
                            >
                                تعديل
                            </Link>
                        </div>
                    </div>
                </article>
            </div>

            <!-- Topics: subject registry table -->
            <div
                v-else-if="taxonomyType === 'topics'"
                class="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d10]"
            >
                <table class="w-full text-start text-sm">
                    <caption class="sr-only">
                        الموضوعات التخصصية مع عدد المصنفات المرتبطة بكل موضوع
                    </caption>
                    <thead class="border-b border-white/10 bg-white/[0.02] text-[11px] font-bold text-zinc-500">
                        <tr>
                            <th scope="col" class="px-4 py-3 text-start">#</th>
                            <th scope="col" class="px-4 py-3 text-start">الموضوع</th>
                            <th scope="col" class="px-4 py-3 text-start">المعرّف</th>
                            <th scope="col" class="px-4 py-3 text-start">المصنفات المرتبطة</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-white/5">
                        <tr
                            v-for="(topic, index) in topicRows"
                            :key="topic.id"
                            class="transition hover:bg-white/[0.03]"
                        >
                            <td class="px-4 py-3 font-mono text-[11px] text-zinc-600">{{ pad2(index + 1) }}</td>
                            <td class="px-4 py-3 font-bold text-white">{{ topic.name }}</td>
                            <td class="px-4 py-3">
                                <span
                                    class="rounded-md bg-white/5 px-2 py-0.5 font-mono text-[11px] text-zinc-400"
                                    dir="ltr"
                                >
                                    {{ topic.slug }}
                                </span>
                            </td>
                            <td class="px-4 py-3">
                                <span
                                    class="inline-flex items-center gap-1.5 rounded-full border border-purple-500/20 bg-purple-500/10 px-2.5 py-0.5 text-[10px] font-black text-purple-200"
                                >
                                    {{ topic.books_count.toLocaleString() }} مصنف
                                </span>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <!-- Tags: weighted semantic cloud -->
            <div v-else-if="taxonomyType === 'tags'" class="rounded-2xl border border-white/10 bg-[#0d0d10] p-5">
                <div class="flex flex-wrap gap-2.5">
                    <span
                        v-for="tag in indexedRows"
                        :key="tag.id"
                        class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-bold text-zinc-300 transition hover:border-purple-500/30 hover:bg-purple-500/5 hover:text-white"
                        :title="`#${tag.slug}`"
                    >
                        <span class="text-purple-300/80" aria-hidden="true">#</span>
                        <span>{{ tag.name }}</span>
                        <span
                            class="rounded-full bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-black text-purple-200"
                        >
                            {{ tag.books_count.toLocaleString() }}
                        </span>
                    </span>
                </div>
            </div>

            <!-- Categories: hierarchical index list -->
            <div v-else class="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d10]">
                <ul class="divide-y divide-white/5">
                    <li
                        v-for="category in indexedRows"
                        :key="category.id"
                        class="flex flex-wrap items-center gap-3 px-4 py-3 transition hover:bg-white/[0.03]"
                    >
                        <span class="w-8 shrink-0 font-mono text-[10px] text-zinc-600">
                            {{ category.serial_number }}
                        </span>
                        <span
                            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-purple-500/20 bg-purple-500/10 text-sm"
                            aria-hidden="true"
                        >
                            📁
                        </span>
                        <div class="min-w-0 flex-1">
                            <p class="truncate text-sm font-bold text-white" :title="category.name">
                                {{ category.name }}
                            </p>
                            <p class="truncate font-mono text-[10px] text-zinc-500" dir="ltr">{{ category.slug }}</p>
                        </div>
                        <div class="flex min-w-24 flex-1 items-center gap-2 sm:max-w-64">
                            <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                                <div
                                    class="h-full rounded-full bg-purple-500/70"
                                    :style="{ width: `${indexedWidth(category.books_count)}%` }"
                                ></div>
                            </div>
                            <span class="w-14 shrink-0 text-end text-[10px] font-black text-purple-200">
                                {{ category.books_count.toLocaleString() }}
                            </span>
                        </div>
                    </li>
                </ul>
            </div>
        </template>
    </section>
</template>

<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

import type {
    CategoryRow,
    CollectionRow,
    SeriesRow,
    TagRow,
    TaxonomyRow,
    TaxonomyType,
    TopicRow,
} from '../../../composables/useAdminCockpit';

const props = defineProps<{
    taxonomyType: TaxonomyType;
    items: TaxonomyRow[];
}>();

const searchQuery = ref('');

const labels: Record<TaxonomyType, string> = {
    collections: 'المجموعات المعرفية',
    series: 'السلاسل العلمية',
    topics: 'الموضوعات التخصصية',
    tags: 'الأوسمة والكلمات المفتاحية',
    categories: 'التصنيفات والفئات',
};

const descriptions: Record<TaxonomyType, string> = {
    collections: 'تنظيم المصنفات في حقائب ومجموعات موضوعية متكاملة الأصول.',
    series: 'إدارة السلاسل والموسوعات العلمية وترقيم الأجزاء والمجلدات.',
    topics: 'مكنز رؤوس الموضوعات والمسائل العلمية الدقيقة.',
    tags: 'سحابة الأوسمة والدلالات الموضوعية والكلمات المفتاحية.',
    categories: 'شجرة العلوم الهرمية لتصنيف المعارف والفنون.',
};

const icons: Record<TaxonomyType, string> = {
    collections: '📦',
    series: '📚',
    topics: '💡',
    tags: '🏷️',
    categories: '📁',
};

const emptyTitles: Record<TaxonomyType, string> = {
    collections: 'لا توجد مجموعات معرفية مدرجة بعد',
    series: 'لا توجد سلاسل علمية مدرجة بعد',
    topics: 'لا توجد موضوعات تخصصية مفهرسة بعد',
    tags: 'لا توجد أوسمة مفهرسة بعد',
    categories: 'لا توجد تصنيفات مفهرسة بعد',
};

const title = computed(() => labels[props.taxonomyType]);
const description = computed(() => descriptions[props.taxonomyType]);
const icon = computed(() => icons[props.taxonomyType]);
const emptyTitle = computed(() => emptyTitles[props.taxonomyType]);

function isCollectionRow(row: TaxonomyRow): row is CollectionRow {
    return 'is_public' in row;
}

function isSeriesRow(row: TaxonomyRow): row is SeriesRow {
    return 'order_column' in row;
}

function isTopicRow(row: TaxonomyRow): row is TopicRow {
    return 'slug' in row && !('serial_number' in row);
}

function isIndexedRow(row: TaxonomyRow): row is TagRow | CategoryRow {
    return 'serial_number' in row;
}

function haystack(item: TaxonomyRow): string {
    const parts: string[] = [];

    if ('name' in item) parts.push(item.name);
    if ('title' in item) parts.push(item.title);
    if ('slug' in item) parts.push(item.slug);
    if ('description' in item) parts.push(item.description);
    if ('user_name' in item) parts.push(item.user_name);

    return parts.join(' ').toLowerCase();
}

const filteredItems = computed(() => {
    const query = searchQuery.value.trim().toLowerCase();
    if (!query) return props.items;

    return props.items.filter((item) => haystack(item).includes(query));
});

const collectionRows = computed(() => filteredItems.value.filter(isCollectionRow));
const seriesRows = computed(() => filteredItems.value.filter(isSeriesRow));
const topicRows = computed(() => filteredItems.value.filter(isTopicRow));
const indexedRows = computed(() => filteredItems.value.filter(isIndexedRow));

const visibleCount = computed(() => {
    switch (props.taxonomyType) {
        case 'collections':
            return collectionRows.value.length;
        case 'series':
            return seriesRows.value.length;
        case 'topics':
            return topicRows.value.length;
        case 'tags':
        case 'categories':
            return indexedRows.value.length;
    }
});

const summary = computed<{ label: string; value: number }>(() => {
    switch (props.taxonomyType) {
        case 'collections':
            return {
                label: 'الأصول المربوطة',
                value: props.items.filter(isCollectionRow).reduce((total, row) => total + row.entities_count, 0),
            };
        case 'series':
            return {
                label: 'المصنفات المرتبطة',
                value: props.items.filter(isSeriesRow).reduce((total, row) => total + row.books_count, 0),
            };
        case 'topics':
            return {
                label: 'المصنفات المرتبطة',
                value: props.items.filter(isTopicRow).reduce((total, row) => total + row.books_count, 0),
            };
        case 'tags':
        case 'categories':
            return {
                label: 'المصنفات المرتبطة',
                value: props.items.filter(isIndexedRow).reduce((total, row) => total + row.books_count, 0),
            };
    }
});

const maxSeriesBooks = computed(() => Math.max(1, ...props.items.filter(isSeriesRow).map((row) => row.books_count)));
const maxIndexedBooks = computed(() => Math.max(1, ...props.items.filter(isIndexedRow).map((row) => row.books_count)));

function seriesWidth(count: number): number {
    return Math.round((count / maxSeriesBooks.value) * 100);
}

function indexedWidth(count: number): number {
    return Math.round((count / maxIndexedBooks.value) * 100);
}

function pad2(value: number): string {
    return String(value).padStart(2, '0');
}
</script>
