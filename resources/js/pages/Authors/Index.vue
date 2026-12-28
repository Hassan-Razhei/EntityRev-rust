<template>
    <AppLayout title="الأعلام والمؤلفون">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">الأعلام والمؤلفون</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
                    إدارة تراجم المؤلفين وبياناتهم الاستنادية
                </p>
            </div>
            <div class="flex items-center gap-3">
                <button
                    v-if="canBulkDelete && selected.length > 0"
                    type="button"
                    class="rounded-xl bg-red-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-red-500/20 transition hover:bg-red-500 active:scale-95"
                    @click="bulkDestroy('هل أنت متأكد من حذف المؤلفين المحددين؟')"
                >
                    حذف المحدد ({{ selected.length }})
                </button>
                <Link
                    v-if="canCurate"
                    href="/authors/create"
                    class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
                >
                    + إضافة مؤلف جديد
                </Link>
            </div>
        </div>

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في أسماء المؤلفين وتراجمهم..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <button
                type="submit"
                class="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 active:scale-95"
            >
                بحث
            </button>
        </form>

        <IndexTable :columns="columns" :rows="authors.data" empty="لا يوجد مؤلفون مطابقون.">
            <template #header-c0>
                <input
                    v-model="allSelected"
                    type="checkbox"
                    class="h-4 w-4 rounded border-white/20 bg-black/40 accent-emerald-500"
                />
            </template>
            <template #cell-c0="{ row }">
                <input
                    v-model="selected"
                    :value="row.id"
                    type="checkbox"
                    class="h-4 w-4 rounded border-white/20 bg-black/40 accent-emerald-500"
                />
            </template>
            <template #cell-c1="{ row }">
                <div class="flex items-center gap-3">
                    <span
                        class="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-sm font-black text-emerald-400"
                    >
                        {{ row.full_name.slice(0, 1) }}
                    </span>
                    <div>
                        <p class="font-bold text-white">{{ row.full_name }}</p>
                        <p class="text-xs text-gray-500">{{ row.slug }}</p>
                    </div>
                </div>
            </template>
            <template #cell-c2="{ row }">
                {{ row.famous_name }}
            </template>
            <template #cell-c3="{ row }">
                {{ row.century_hijri ?? '—' }}
            </template>
            <template #cell-c4="{ row }">
                {{ row.madhab ?? '—' }}
            </template>
            <template #cell-c5="{ row }">
                <span
                    v-if="row.is_verified"
                    class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                >
                    موثّق
                </span>
                <span v-else class="rounded-full border border-white/10 px-3 py-1 text-xs font-bold text-gray-500">
                    غير موثّق
                </span>
            </template>
            <template #cell-c6="{ row }">
                <div class="flex items-center justify-end gap-2 text-xs font-bold">
                    <Link
                        :href="`/authors/${row.id}`"
                        class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                    >
                        عرض
                    </Link>
                    <Link
                        v-if="canCurate"
                        :href="`/authors/${row.id}/edit`"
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

        <IndexPagination :links="authors.links" />
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import { useBulkSelection } from '../../composables/useBulkSelection';
import IndexTable from '../../components/shared/IndexTable.vue';
import IndexPagination from '../../components/shared/IndexPagination.vue';
import { useResourceAuth, type IndexColumn, type Paginator } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface AuthorRow {
    id: string;
    full_name: string;
    famous_name: string;
    slug: string;
    century_hijri: number | null;
    madhab: string | null;
    is_verified: boolean;
}

const props = defineProps<{
    authors: Paginator<AuthorRow>;
    filters: { q: string };
}>();

const columns: IndexColumn[] = [
    { key: 'c0', label: '', headerClass: 'w-12 px-5 py-4 text-center', cellClass: 'px-5 py-4 text-center' },
    { key: 'c1', label: 'المؤلف', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c2', label: 'الاسم المشهور', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c3', label: 'القرن', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c4', label: 'المذهب', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c5', label: 'الضبط', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c6', label: 'الإجراءات', headerClass: 'px-5 py-4 text-left', cellClass: 'px-5 py-4' },
];

const { canCurate, canSoftDelete } = useResourceAuth();

const term = ref(props.filters.q);

const { allSelected, bulkDestroy, canBulkDelete, selected } = useBulkSelection(
    computed(() => props.authors.data),
    '/authors/bulk-destroy',
);

const search = () => router.get('/authors', { q: term.value }, { preserveState: true, replace: true });

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذا المؤلف؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/authors/${id}`);
};
</script>
