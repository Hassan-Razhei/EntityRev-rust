<template>
    <AppLayout title="المجموعات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">المجموعات</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
                    مجموعات مختارة من الأعمال ينشئها المستخدمون
                </p>
            </div>
            <Link
                v-if="canCurate"
                href="/collections/create"
                class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
            >
                + إضافة مجموعة
            </Link>
        </div>

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في المجموعات..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <button
                type="submit"
                class="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 active:scale-95"
            >
                بحث
            </button>
        </form>

        <IndexTable :columns="columns" :rows="collections.data" empty="لا توجد مجموعات مطابقة.">
            <template #cell-c0="{ row }">
                <p class="font-bold text-white">{{ row.name }}</p>
                <p class="text-xs text-gray-500">{{ row.slug ?? '—' }}</p>
            </template>
            <template #cell-c1="{ row }">
                {{ row.user?.name ?? '—' }}
            </template>
            <template #cell-c2="{ row }">
                <span
                    v-if="row.is_public"
                    class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                >
                    عامة
                </span>
                <span v-else class="rounded-full border border-white/10 px-3 py-1 text-xs font-bold text-gray-500">
                    خاصة
                </span>
            </template>
            <template #cell-c3="{ row }">
                {{ row.items_count }}
            </template>
            <template #cell-c4="{ row }">
                <div class="flex items-center justify-end gap-2 text-xs font-bold">
                    <Link
                        :href="`/collections/${row.id}`"
                        class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                    >
                        عرض
                    </Link>
                    <Link
                        v-if="canCurate"
                        :href="`/collections/${row.id}/edit`"
                        class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                    >
                        تعديل
                    </Link>
                    <button
                        v-if="canSoftDelete"
                        type="button"
                        class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                        @click="destroy(row.id)"
                    >
                        حذف
                    </button>
                </div>
            </template>
        </IndexTable>

        <IndexPagination :links="collections.links" />
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { ref } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import IndexTable from '../../components/shared/IndexTable.vue';
import IndexPagination from '../../components/shared/IndexPagination.vue';
import { useResourceAuth, type IndexColumn, type Paginator } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface CollectionRow {
    id: string;
    name: string;
    slug: string | null;
    is_public: boolean;
    items_count: number;
    user: { id: string; name: string } | null;
}

const props = defineProps<{
    collections: Paginator<CollectionRow>;
    filters: { q: string };
}>();

const columns: IndexColumn[] = [
    { key: 'c0', label: 'المجموعة', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c1', label: 'المالك', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c2', label: 'الظهور', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c3', label: 'العناصر', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c4', label: 'الإجراءات', headerClass: 'px-5 py-4 text-left', cellClass: 'px-5 py-4' },
];

const { canCurate, canSoftDelete } = useResourceAuth();

const term = ref(props.filters.q);

const search = () => router.get('/collections', { q: term.value }, { preserveState: true, replace: true });

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذه المجموعة؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/collections/${id}`);
};
</script>
