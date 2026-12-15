<template>
    <div class="min-h-screen bg-[#0a0a0a] text-[#EDEDEC] font-sans p-6" dir="rtl">
        <Head title="البحث الشامل" />

        <div class="mx-auto max-w-3xl space-y-6">
            <div class="rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-xl">
                <h1 class="text-2xl font-bold">البحث الشامل</h1>
                <p class="mt-1 text-sm text-gray-400">ابحث في الكتب والمخطوطات والوسائط</p>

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

            <div class="rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-gray-400">
                لا توجد نتائج معروضة بعد.
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3';
import { ref } from 'vue';

const props = defineProps<{
    term: string;
    results: Record<string, unknown>;
}>();

const query = ref(props.term);

const submit = () => router.get('/search', { q: query.value });
</script>
