<template>
    <AppLayout title="سجل النشاطات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">سجل النشاطات</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
                    تتبع العمليات والتغييرات المنفذة في النظام
                </p>
            </div>
        </div>

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في الوصف أو اسم المستخدم..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <input
                v-model="activityType"
                type="search"
                placeholder="نوع النشاط (created, updated...)"
                class="w-64 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
        </form>

        <ol class="relative space-y-3 border-r border-white/10 pr-6">
            <li v-for="activity in activities.data" :key="activity.id" class="relative">
                <span class="absolute top-7 -right-[31px] h-3 w-3 rounded-full border-2 border-[#0a0a0a] bg-emerald-500" />
                <article class="rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:border-emerald-500/20">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <div class="flex items-center gap-3">
                            <span class="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/10 text-xs font-black text-emerald-400">
                                {{ activity.user?.name?.slice(0, 1) ?? 'ن' }}
                            </span>
                            <div>
                                <p class="text-sm font-black text-white">{{ activity.user?.name ?? 'النظام التلقائي' }}</p>
                                <p class="text-xs text-gray-500">{{ formatDate(activity.created_at) }}</p>
                            </div>
                        </div>
                        <span class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400">
                            {{ activity.activity_type }}
                        </span>
                    </div>

                    <p v-if="activity.description" class="mt-3 text-sm text-gray-300">{{ activity.description }}</p>

                    <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-3 text-xs text-gray-500">
                        <span>
                            {{ entityLabel(activity.entity_type) }}:
                            <span class="font-mono text-gray-400">{{ activity.entity_id }}</span>
                        </span>
                        <Link
                            :href="`/activities/${activity.id}`"
                            class="rounded-lg border border-white/10 px-3 py-1.5 font-bold text-gray-300 transition hover:border-white/30"
                        >
                            عرض التفاصيل
                        </Link>
                    </div>
                </article>
            </li>

            <li v-if="activities.data.length === 0" class="rounded-2xl border border-white/10 bg-white/5 px-5 py-12 text-center text-gray-500">
                لا توجد نشاطات مطابقة.
            </li>
        </ol>

        <nav class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <template v-for="(link, index) in activities.links" :key="index">
                <Link
                    v-if="link.url"
                    :href="link.url"
                    preserve-scroll
                    class="rounded-lg border px-4 py-2 text-xs font-bold transition"
                    :class="
                        link.active
                            ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                            : 'border-white/10 text-gray-400 hover:border-white/30'
                    "
                    v-html="link.label"
                />
                <span
                    v-else
                    class="rounded-lg border border-white/5 px-4 py-2 text-xs font-bold text-gray-600"
                    v-html="link.label"
                />
            </template>
        </nav>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { ref } from 'vue';

import AppLayout from '../../layouts/AppLayout.vue';

interface ActivityRow {
    id: string;
    activity_type: string;
    description: string | null;
    entity_type: string;
    entity_id: string;
    created_at: string;
    user: { name: string } | null;
}

interface LinkEntry {
    url: string | null;
    label: string;
    active: boolean;
}

interface Paginator<T> {
    data: T[];
    links: LinkEntry[];
    total: number;
}

const props = defineProps<{
    activities: Paginator<ActivityRow>;
    filters: { search: string; activity_type: string | null };
}>();

const term = ref(props.filters.search);
const activityType = ref(props.filters.activity_type ?? '');

const entityLabels: Record<string, string> = {
    book: 'كتاب',
    manuscript: 'مخطوطة',
    audio: 'صوتي',
    video: 'مرئي',
    content_node: 'عقدة محتوى',
};

const entityLabel = (value: string) => entityLabels[value] ?? value;

const formatDate = (value: string) => new Date(value).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });

const search = () =>
    router.get(
        '/activities',
        { search: term.value, activity_type: activityType.value },
        { preserveState: true, replace: true },
    );
</script>
