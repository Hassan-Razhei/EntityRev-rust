<template>
    <AppLayout title="البحث الشامل">
        <div class="mx-auto max-w-5xl space-y-6">
            <div
                class="relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl sm:p-8"
            >
                <div
                    class="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl"
                    aria-hidden="true"
                />
                <div
                    class="pointer-events-none absolute -right-24 -bottom-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl"
                    aria-hidden="true"
                />

                <div class="relative">
                    <div class="flex items-start gap-4">
                        <span
                            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-blue-600 to-purple-600 text-white shadow-lg shadow-purple-500/20"
                        >
                            <svg
                                class="h-6 w-6"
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
                        </span>
                        <div class="min-w-0">
                            <h1 class="text-2xl font-black sm:text-3xl">البحث الشامل</h1>
                            <p class="mt-1 text-sm text-gray-400">
                                ابحث في الكتب والمخطوطات والوسائط والأعلام وبقية أقسام المكتبة
                            </p>
                        </div>
                    </div>

                    <form
                        role="search"
                        aria-label="البحث في المكتبة"
                        class="mt-6 flex flex-col gap-3 sm:flex-row"
                        :aria-busy="processing ? 'true' : undefined"
                        @submit.prevent="submit"
                    >
                        <label for="search-query" class="sr-only">البحث في المكتبة</label>
                        <div class="relative min-w-0 flex-1">
                            <svg
                                class="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500"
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
                                id="search-query"
                                v-model="query"
                                name="q"
                                type="search"
                                maxlength="100"
                                placeholder="اكتب كلمة البحث..."
                                :aria-invalid="validationMessage ? 'true' : undefined"
                                :aria-describedby="validationMessage ? 'search-validation-error' : undefined"
                                class="w-full min-w-0 rounded-2xl border border-white/10 bg-black/20 py-3.5 ps-12 pe-4 text-white placeholder:text-gray-500 focus:border-transparent focus:ring-2 focus:ring-purple-600 focus:outline-none dark:placeholder:text-zinc-400 dark:focus:ring-purple-400"
                            />
                        </div>
                        <button
                            type="submit"
                            :disabled="processing"
                            :aria-busy="processing ? 'true' : undefined"
                            class="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-blue-600 to-purple-600 px-6 py-3.5 font-medium text-white shadow-lg shadow-purple-500/20 transition hover:from-blue-500 hover:to-purple-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 disabled:active:scale-100 sm:w-auto"
                        >
                            <svg
                                v-if="processing"
                                class="h-4 w-4 animate-spin motion-reduce:animate-none"
                                viewBox="0 0 24 24"
                                fill="none"
                                aria-hidden="true"
                            >
                                <circle
                                    class="opacity-25"
                                    cx="12"
                                    cy="12"
                                    r="10"
                                    stroke="currentColor"
                                    stroke-width="3"
                                />
                                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z" />
                            </svg>
                            {{ processing ? 'جارٍ البحث...' : 'بحث' }}
                        </button>
                    </form>

                    <p
                        v-if="validationMessage"
                        id="search-validation-error"
                        role="alert"
                        class="mt-3 flex items-start gap-2.5 rounded-xl border border-red-500/20 bg-red-500/5 px-3.5 py-2.5 text-sm font-medium text-red-500 dark:text-red-400"
                    >
                        <svg
                            class="mt-0.5 h-4 w-4 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                            />
                        </svg>
                        <span>{{ validationMessage }}</span>
                    </p>

                    <div
                        v-if="requestError"
                        role="alert"
                        class="mt-3 flex flex-col gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-500 sm:flex-row sm:items-center sm:justify-between dark:text-red-400"
                    >
                        <div class="flex items-start gap-2.5">
                            <svg
                                class="mt-0.5 h-4 w-4 shrink-0"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                />
                            </svg>
                            <p>{{ requestError }}</p>
                        </div>
                        <button
                            type="button"
                            data-test="search-retry"
                            :disabled="processing"
                            class="shrink-0 rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-bold transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-70"
                            @click="submit"
                        >
                            إعادة المحاولة
                        </button>
                    </div>

                    <div
                        v-if="props.term && !validationMessage"
                        class="mt-5 flex flex-wrap items-center gap-2 text-sm text-gray-400"
                    >
                        <span>نتائج البحث عن:</span>
                        <span
                            class="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1 text-xs font-bold text-white"
                        >
                            {{ props.term }}
                        </span>
                        <span
                            v-if="hasResults"
                            class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-bold text-emerald-300 tabular-nums"
                        >
                            {{ totalResults }} نتيجة
                        </span>
                    </div>

                    <p data-test="search-status" role="status" aria-live="polite" aria-atomic="true" class="sr-only">
                        {{ announcement }}
                    </p>
                </div>
            </div>

            <div
                v-if="!validationMessage && hasResults"
                class="grid gap-4 transition-opacity md:grid-cols-2 lg:grid-cols-3"
                :class="processing ? 'opacity-60' : ''"
                :aria-busy="processing ? 'true' : undefined"
            >
                <section
                    v-for="group in populatedGroups"
                    :key="group.key"
                    :data-test="`search-group-${group.key}`"
                    class="flex flex-col rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:border-emerald-500/20"
                >
                    <div class="flex items-center justify-between gap-3">
                        <h2 class="flex min-w-0 items-center gap-2 text-sm font-black text-emerald-400">
                            <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
                            <span class="truncate">{{ group.label }}</span>
                        </h2>
                        <span
                            data-test="group-count"
                            class="shrink-0 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 tabular-nums"
                        >
                            {{ group.total }}
                        </span>
                    </div>
                    <ul class="mt-4 space-y-2">
                        <li v-for="item in group.items" :key="item.id">
                            <Link
                                :href="`${group.href}/${item.id}`"
                                class="group flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-black/20 px-4 py-3 text-sm font-bold text-white transition hover:border-emerald-500/40 hover:bg-emerald-500/5"
                            >
                                <span class="min-w-0 break-words">{{ item.title }}</span>
                                <svg
                                    class="h-4 w-4 shrink-0 text-gray-500 transition group-hover:text-emerald-400"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="2"
                                    viewBox="0 0 24 24"
                                    aria-hidden="true"
                                >
                                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m7 7l-7-7 7-7" />
                                </svg>
                            </Link>
                        </li>
                    </ul>
                    <Link
                        v-if="group.total > group.items.length"
                        :href="group.allHref"
                        class="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 transition hover:underline"
                    >
                        عرض كل النتائج ({{ group.total }})
                        <svg
                            class="h-3.5 w-3.5"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m7 7l-7-7 7-7" />
                        </svg>
                    </Link>
                </section>
            </div>

            <div
                v-else-if="!validationMessage && props.term"
                class="rounded-3xl border border-white/10 bg-white/5 p-10 text-center"
            >
                <span
                    class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-black/20 text-gray-500"
                >
                    <svg
                        class="h-5 w-5"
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
                </span>
                <p class="mt-4 text-sm font-bold text-white">لا توجد نتائج مطابقة لبحثك.</p>
                <p class="mt-1 text-sm text-gray-400">جرّب كلمة بحث أقصر أو تحقق من الإملاء.</p>
            </div>

            <div v-else-if="!validationMessage" class="rounded-3xl border border-white/10 bg-white/5 p-10 text-center">
                <span
                    class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                >
                    <svg
                        class="h-5 w-5"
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
                </span>
                <p class="mt-4 text-sm font-bold text-white">ابحث في جميع أقسام المكتبة</p>
                <p class="mt-1 text-sm text-gray-400">اكتب كلمة البحث لعرض النتائج من كل أقسام المكتبة.</p>
            </div>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';

import AppLayout from '../../layouts/AppLayout.vue';

const MAX_QUERY_LENGTH = 100;
const QUERY_TOO_LONG = 'كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.';

interface SearchHit {
    id: string;
    title: string;
}

interface SearchResults {
    books: SearchHit[];
    manuscripts: SearchHit[];
    audios: SearchHit[];
    videos: SearchHit[];
    authors: SearchHit[];
    publishers: SearchHit[];
    bookers: SearchHit[];
    categories: SearchHit[];
    topics: SearchHit[];
    series: SearchHit[];
    collections: SearchHit[];
    tags: SearchHit[];
    languages: SearchHit[];
    shelves: SearchHit[];
    comments: SearchHit[];
    notes: SearchHit[];
    activities: SearchHit[];
    deletions: SearchHit[];
}

interface SearchTotals {
    books: number;
    manuscripts: number;
    audios: number;
    videos: number;
    authors: number;
    publishers: number;
    bookers: number;
    categories: number;
    topics: number;
    series: number;
    collections: number;
    tags: number;
    languages: number;
    shelves: number;
    comments: number;
    notes: number;
    activities: number;
    deletions: number;
}

interface SearchGroup {
    key: keyof SearchResults;
    label: string;
    href: string;
    queryParam?: 'q' | 'search';
}

const GROUPS: SearchGroup[] = [
    { key: 'books', label: 'الكتب', href: '/books' },
    { key: 'manuscripts', label: 'المخطوطات', href: '/manuscripts' },
    { key: 'audios', label: 'الصوتيات', href: '/audios' },
    { key: 'videos', label: 'المرئيات', href: '/videos' },
    { key: 'authors', label: 'الأعلام', href: '/authors' },
    { key: 'publishers', label: 'دور النشر', href: '/publishers' },
    { key: 'bookers', label: 'المساهمون', href: '/bookers' },
    { key: 'categories', label: 'التصنيفات', href: '/categories' },
    { key: 'topics', label: 'الموضوعات', href: '/topics' },
    { key: 'series', label: 'السلاسل', href: '/series' },
    { key: 'collections', label: 'المجموعات', href: '/collections' },
    { key: 'tags', label: 'الوسوم', href: '/tags' },
    { key: 'languages', label: 'اللغات', href: '/languages' },
    { key: 'shelves', label: 'الرفوف', href: '/shelves' },
    { key: 'comments', label: 'التعليقات', href: '/comments' },
    { key: 'notes', label: 'الملاحظات', href: '/notes' },
    { key: 'activities', label: 'النشاطات', href: '/activities', queryParam: 'search' },
    { key: 'deletions', label: 'المحذوفات', href: '/deletions', queryParam: 'search' },
];

const props = defineProps<{
    term: string;
    results: SearchResults;
    totals: SearchTotals;
    validation_error?: string | null;
}>();

const query = ref(props.term);
const localError = ref('');
const serverError = ref(props.validation_error ?? '');
const requestError = ref('');
const processing = ref(false);

watch(
    () => props.term,
    (term) => {
        query.value = term;
        localError.value = '';
        requestError.value = '';
    },
);

watch(
    () => props.validation_error,
    (message) => {
        serverError.value = message ?? '';
    },
);

const validationMessage = computed(() => localError.value || serverError.value);

const groups = computed(() =>
    GROUPS.map((group) => {
        const items = props.results[group.key] ?? [];
        const total = props.totals[group.key] ?? items.length;

        return {
            ...group,
            items,
            total,
            allHref: `${group.href}?${group.queryParam ?? 'q'}=${encodeURIComponent(props.term)}`,
        };
    }),
);

const populatedGroups = computed(() => groups.value.filter((group) => group.items.length > 0));
const hasResults = computed(() => populatedGroups.value.length > 0);
const totalResults = computed(() => groups.value.reduce((sum, group) => sum + group.total, 0));

const announcement = computed(() => {
    if (validationMessage.value || !props.term) {
        return '';
    }

    if (!hasResults.value) {
        return 'لا توجد نتائج مطابقة لبحثك.';
    }

    return `تم العثور على ${totalResults.value} نتيجة لبحثك عن ${props.term}.`;
});

function submit(): void {
    if (processing.value) {
        return;
    }

    const term = query.value.trim();

    if (term.length > MAX_QUERY_LENGTH) {
        localError.value = QUERY_TOO_LONG;
        serverError.value = '';

        return;
    }

    localError.value = '';
    serverError.value = '';
    requestError.value = '';
    processing.value = true;

    router.get(
        '/search',
        { q: term },
        {
            preserveState: true,
            onFinish: () => {
                processing.value = false;
            },
            onNetworkError: () => {
                requestError.value = 'تعذر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.';

                return false;
            },
            onHttpException: () => {
                requestError.value = 'تعذر إكمال البحث حاليًا. أعد المحاولة بعد قليل.';

                return false;
            },
        },
    );
}
</script>
