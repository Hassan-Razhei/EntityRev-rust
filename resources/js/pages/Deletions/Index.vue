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

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في السبب أو اسم المستخدم..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <button
                type="submit"
                class="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 active:scale-95"
            >
                بحث
            </button>
        </form>

        <IndexTable :columns="columns" :rows="deletions.data" empty="لا توجد سجلات محذوفة مطابقة.">
            <template #cell-c0="{ row }">
                {{ entityLabel(row.entity_type) }}
            </template>
            <template #cell-c1="{ row }">
                {{ row.entity_id }}
            </template>
            <template #cell-c2="{ row }">
                {{ row.user?.name ?? 'النظام التلقائي' }}
            </template>
            <template #cell-c3="{ row }">
                {{ row.reason ?? '—' }}
            </template>
            <template #cell-c4="{ row }">
                {{ formatDate(row.deleted_at) }}
            </template>
            <template #cell-c5="{ row }">
                <Link
                    :href="`/deletions/${row.id}`"
                    class="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold text-gray-300 transition hover:border-white/30"
                >
                    عرض
                </Link>
            </template>
        </IndexTable>

        <IndexPagination :links="deletions.links" />
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { ref } from 'vue';

import IndexTable from '../../components/shared/IndexTable.vue';
import IndexPagination from '../../components/shared/IndexPagination.vue';
import type { IndexColumn, Paginator } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface DeletionRow {
    id: string;
    entity_type: string;
    entity_id: string;
    reason: string | null;
    deleted_at: string;
    user: { name: string } | null;
}

const props = defineProps<{
    deletions: Paginator<DeletionRow>;
    filters: { search: string };
}>();

const columns: IndexColumn[] = [
    { key: 'c0', label: 'نوع الكيان', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 font-bold text-white' },
    {
        key: 'c1',
        label: 'معرّف الكيان',
        headerClass: 'px-5 py-4',
        cellClass: 'px-5 py-4 font-mono text-xs text-gray-400',
    },
    { key: 'c2', label: 'المنفّذ', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c3', label: 'السبب', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c4', label: 'تاريخ الحذف', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c5', label: 'الإجراءات', headerClass: 'px-5 py-4 text-left', cellClass: 'px-5 py-4 text-left' },
];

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
