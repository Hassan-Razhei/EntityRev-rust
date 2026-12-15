<template>
    <AppLayout title="سلة المحذوفات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">سلة المحذوفات</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
                    لقطات السجلات المحذوفة لأغراض المراجعة والاسترجاع
                </p>
            </div>
        </div>

        <form class="mb-6" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في السبب أو اسم المستخدم..."
                class="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
        </form>

        <div class="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            <table class="w-full text-right text-sm">
                <thead class="border-b border-white/10 bg-black/20 text-xs tracking-wider text-gray-500 uppercase">
                    <tr>
                        <th class="px-5 py-4">نوع الكيان</th>
                        <th class="px-5 py-4">معرّف الكيان</th>
                        <th class="px-5 py-4">المنفّذ</th>
                        <th class="px-5 py-4">السبب</th>
                        <th class="px-5 py-4">تاريخ الحذف</th>
                        <th class="px-5 py-4 text-left">الإجراءات</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-white/5">
                    <tr v-for="deletion in deletions.data" :key="deletion.id" class="transition hover:bg-white/5">
                        <td class="px-5 py-4 font-bold text-white">{{ entityLabel(deletion.entity_type) }}</td>
                        <td class="px-5 py-4 font-mono text-xs text-gray-400">{{ deletion.entity_id }}</td>
                        <td class="px-5 py-4 text-gray-400">{{ deletion.user?.name ?? 'النظام التلقائي' }}</td>
                        <td class="px-5 py-4 text-gray-400">{{ deletion.reason ?? '—' }}</td>
                        <td class="px-5 py-4 text-gray-400">{{ formatDate(deletion.deleted_at) }}</td>
                        <td class="px-5 py-4 text-left">
                            <Link
                                :href="`/deletions/${deletion.id}`"
                                class="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold text-gray-300 transition hover:border-white/30"
                            >
                                عرض
                            </Link>
                        </td>
                    </tr>
                    <tr v-if="deletions.data.length === 0">
                        <td colspan="6" class="px-5 py-12 text-center text-gray-500">لا توجد سجلات محذوفة مطابقة.</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <nav class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <template v-for="(link, index) in deletions.links" :key="index">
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

interface DeletionRow {
    id: string;
    entity_type: string;
    entity_id: string;
    reason: string | null;
    deleted_at: string;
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
    deletions: Paginator<DeletionRow>;
    filters: { search: string };
}>();

const term = ref(props.filters.search);

const entityLabels: Record<string, string> = {
    book: 'كتاب',
    manuscript: 'مخطوطة',
    audio: 'صوتي',
    video: 'مرئي',
    content_node: 'عقدة محتوى',
};

const entityLabel = (value: string) => entityLabels[value] ?? value;

const formatDate = (value: string) => new Date(value).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });

const search = () => router.get('/deletions', { search: term.value }, { preserveState: true, replace: true });
</script>
