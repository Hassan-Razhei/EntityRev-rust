<template>
    <AppLayout title="البحث الشامل">
        <div class="mx-auto max-w-5xl space-y-6">
            <div class="rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-xl">
                <h1 class="text-2xl font-bold">البحث الشامل</h1>
                <p class="mt-1 text-sm text-gray-400">ابحث في الكتب والمخطوطات والوسائط والأعلام والسلاسل</p>

                <form class="mt-6 flex gap-3" @submit.prevent="submit">
                    <input
                        v-model="query"
                        type="search"
                        placeholder="اكتب كلمة البحث..."
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-purple-500/50 focus:outline-none"
                    />
                    <button
                        type="submit"
                        class="rounded-xl bg-linear-to-r from-blue-600 to-purple-600 px-6 py-3 font-medium text-white transition hover:from-blue-500 hover:to-purple-500"
                    >
                        بحث
                    </button>
                </form>

                <p v-if="props.term" class="mt-4 text-sm text-gray-400">
                    نتائج البحث عن: <span class="text-white">{{ props.term }}</span>
                </p>
            </div>

            <div v-if="hasResults" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <section
                    v-for="group in populatedGroups"
                    :key="group.key"
                    class="rounded-2xl border border-white/10 bg-white/5 p-5"
                >
                    <h2 class="text-sm font-black tracking-widest text-emerald-400 uppercase">
                        {{ group.label }} ({{ group.items.length }})
                    </h2>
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
                </section>
            </div>

            <div
                v-else-if="props.term"
                class="rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-gray-400"
            >
                لا توجد نتائج مطابقة لبحثك.
            </div>

            <div v-else class="rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-gray-400">
                اكتب كلمة البحث لعرض النتائج من كل أقسام المكتبة.
            </div>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';

import AppLayout from '../../layouts/AppLayout.vue';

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
    series: SearchHit[];
}

const props = defineProps<{
    term: string;
    results: SearchResults;
}>();

const query = ref(props.term);

watch(
    () => props.term,
    (term) => {
        query.value = term;
    },
);

const submit = () => router.get('/search', { q: query.value });

const groups = computed(() => [
    { key: 'books', label: 'الكتب', href: '/books', items: props.results.books ?? [] },
    { key: 'manuscripts', label: 'المخطوطات', href: '/manuscripts', items: props.results.manuscripts ?? [] },
    { key: 'audios', label: 'الصوتيات', href: '/audios', items: props.results.audios ?? [] },
    { key: 'videos', label: 'المرئيات', href: '/videos', items: props.results.videos ?? [] },
    { key: 'authors', label: 'الأعلام', href: '/authors', items: props.results.authors ?? [] },
    { key: 'series', label: 'السلاسل', href: '/series', items: props.results.series ?? [] },
]);

const populatedGroups = computed(() => groups.value.filter((group) => group.items.length > 0));
const hasResults = computed(() => populatedGroups.value.length > 0);
</script>
