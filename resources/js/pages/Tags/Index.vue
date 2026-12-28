<template>
    <AppLayout title="الوسوم">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">الوسوم</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">تصنيف الكيانات بوسوم حرة</p>
            </div>
            <div class="flex items-center gap-3">
                <button
                    v-if="canBulkDelete && selected.length > 0"
                    type="button"
                    class="rounded-xl bg-red-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-red-500/20 transition hover:bg-red-500 active:scale-95"
                    @click="bulkDestroy('هل أنت متأكد من حذف الوسوم المحددة؟')"
                >
                    حذف المحدد ({{ selected.length }})
                </button>
                <Link
                    v-if="canCurate"
                    href="/tags/create"
                    class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
                >
                    + إضافة وسم جديد
                </Link>
            </div>
        </div>

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث بالاسم أو النوع..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <input
                v-model="tagType"
                type="search"
                placeholder="النوع (general, topic...)"
                class="w-56 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <button
                type="submit"
                class="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 active:scale-95"
            >
                بحث
            </button>
        </form>

        <IndexTable :columns="columns" :rows="tags.data" empty="لا توجد وسوم مطابقة.">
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
                {{ row.name }}
            </template>
            <template #cell-c2="{ row }">
                <span
                    class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                >
                    {{ row.tag_type }}
                </span>
            </template>
            <template #cell-c3="{ row }">
                {{ row.slug }}
            </template>
            <template #cell-c4="{ row }">
                {{ row.books_count + row.manuscripts_count + row.audios_count + row.videos_count }}
            </template>
            <template #cell-c5="{ row }">
                <div class="flex items-center justify-end gap-2 text-xs font-bold">
                    <Link
                        :href="`/tags/${row.id}`"
                        class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                    >
                        عرض
                    </Link>
                    <Link
                        v-if="canCurate"
                        :href="`/tags/${row.id}/edit`"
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

        <IndexPagination :links="tags.links" />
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

interface TagRow {
    id: string;
    name: string;
    slug: string;
    tag_type: string;
    books_count: number;
    manuscripts_count: number;
    audios_count: number;
    videos_count: number;
}

const props = defineProps<{
    tags: Paginator<TagRow>;
    filters: { q: string; tag_type: string | null };
}>();

const columns: IndexColumn[] = [
    { key: 'c0', label: '', headerClass: 'w-12 px-5 py-4 text-center', cellClass: 'px-5 py-4 text-center' },
    { key: 'c1', label: 'اسم الوسم', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 font-bold text-white' },
    { key: 'c2', label: 'النوع', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c3', label: 'المعرّف النصي', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c4', label: 'الكيانات المرتبطة', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c5', label: 'الإجراءات', headerClass: 'px-5 py-4 text-left', cellClass: 'px-5 py-4' },
];

const { allSelected, bulkDestroy, canBulkDelete, selected } = useBulkSelection(
    computed(() => props.tags.data),
    '/tags/bulk-destroy',
);

const { canCurate, canSoftDelete } = useResourceAuth();

const term = ref(props.filters.q);
const tagType = ref(props.filters.tag_type ?? '');

const search = () =>
    router.get('/tags', { q: term.value, tag_type: tagType.value }, { preserveState: true, replace: true });

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذا الوسم؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/tags/${id}`);
};
</script>
