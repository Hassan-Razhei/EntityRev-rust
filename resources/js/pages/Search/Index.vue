<template>
    <AppLayout title="البحث الشامل">
        <div class="mx-auto max-w-5xl space-y-6">
            <div class="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl sm:p-8">
                <h1 class="text-2xl font-bold">البحث الشامل</h1>
                <p class="mt-1 text-sm text-gray-400">ابحث في الكتب والمخطوطات والوسائط والأعلام وبقية أقسام المكتبة</p>

                <form
                    role="search"
                    aria-label="البحث في المكتبة"
                    class="mt-6 flex flex-col gap-3 sm:flex-row"
                    :aria-busy="processing ? 'true' : undefined"
                    @submit.prevent="submit"
                >
                    <label for="search-query" class="sr-only">البحث في المكتبة</label>
                    <input
                        id="search-query"
                        v-model="query"
                        name="q"
                        type="search"
                        maxlength="100"
                        placeholder="اكتب كلمة البحث..."
                        :aria-invalid="validationMessage ? 'true' : undefined"
                        :aria-describedby="validationMessage ? 'search-validation-error' : undefined"
                        class="w-full min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder:text-gray-500 focus:border-transparent focus:ring-2 focus:ring-purple-600 focus:outline-none dark:placeholder:text-zinc-400 dark:focus:ring-purple-400"
                    />
                    <button
                        type="submit"
                        :disabled="processing"
                        :aria-busy="processing ? 'true' : undefined"
                        class="w-full shrink-0 rounded-xl bg-linear-to-r from-blue-600 to-purple-600 px-6 py-3 font-medium text-white transition hover:from-blue-500 hover:to-purple-500 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
                    >
                        {{ processing ? 'جارٍ البحث...' : 'بحث' }}
                    </button>
                </form>

                <p
                    v-if="validationMessage"
                    id="search-validation-error"
                    role="alert"
                    class="mt-3 text-sm font-medium text-red-500 dark:text-red-400"
                >
                    {{ validationMessage }}
                </p>

                <div
                    v-if="requestError"
                    role="alert"
                    class="mt-3 flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-500 sm:flex-row sm:items-center sm:justify-between dark:text-red-400"
                >
                    <p>{{ requestError }}</p>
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

                <p v-if="props.term && !validationMessage" class="mt-4 text-sm text-gray-400">
                    نتائج البحث عن: <span class="text-white">{{ props.term }}</span>
                </p>

                <p data-test="search-status" role="status" aria-live="polite" aria-atomic="true" class="sr-only">
                    {{ announcement }}
                </p>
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
                    class="rounded-2xl border border-white/10 bg-white/5 p-5"
                >
                    <h2 class="text-sm font-black text-emerald-400">{{ group.label }} ({{ group.total }})</h2>
                    <ul class="mt-4 space-y-2">
                        <li v-for="item in group.items" :key="item.id">
                            <Link
                                :href="`${group.href}/${item.id}`"
                                class="block rounded-xl border border-white/5 bg-black/20 px-4 py-3 text-sm font-bold text-white transition hover:border-emerald-500/40"
                            >
                                {{ item.title }}
                            </Link>
                        </li>
                    </ul>
                    <Link
                        v-if="group.total > group.items.length"
                        :href="group.allHref"
                        class="mt-4 inline-flex text-xs font-bold text-emerald-400 hover:underline"
                    >
                        عرض كل النتائج ({{ group.total }})
                    </Link>
                </section>
            </div>

            <div
                v-else-if="!validationMessage && props.term"
                class="rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-gray-400"
            >
                لا توجد نتائج مطابقة لبحثك.
            </div>

            <div
                v-else-if="!validationMessage"
                class="rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-gray-400"
            >
                اكتب كلمة البحث لعرض النتائج من كل أقسام المكتبة.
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
