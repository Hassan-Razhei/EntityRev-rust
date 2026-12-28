<template>
    <AppLayout title="اللغات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">اللغات</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">لغات الأعمال واتجاه كتابتها</p>
            </div>
            <div class="flex items-center gap-3">
                <button
                    v-if="canBulkDelete && selected.length > 0"
                    type="button"
                    class="rounded-xl bg-red-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-red-500/20 transition hover:bg-red-500 active:scale-95"
                    @click="bulkDestroy('هل أنت متأكد من حذف اللغات المحددة؟')"
                >
                    حذف المحدد ({{ selected.length }})
                </button>
                <Link
                    v-if="canCurate"
                    href="/languages/create"
                    class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
                >
                    + إضافة لغة جديدة
                </Link>
            </div>
        </div>

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث بالاسم أو الرمز..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <select
                @change="search"
                v-model="direction"
                class="w-56 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            >
                <option value="">كل الاتجاهات</option>
                <option value="rtl">من اليمين إلى اليسار</option>
                <option value="ltr">من اليسار إلى اليمين</option>
            </select>
            <button
                type="submit"
                class="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 active:scale-95"
            >
                بحث
            </button>
        </form>

        <IndexTable :columns="columns" :rows="languages.data" empty="لا توجد لغات مطابقة.">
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
                {{ row.code }}
            </template>
            <template #cell-c2="{ row }">
                {{ row.name_arabic }}
            </template>
            <template #cell-c3="{ row }">
                {{ row.name_native }}
            </template>
            <template #cell-c4="{ row }">
                {{ row.direction === 'rtl' ? 'يمين ← يسار' : 'يسار ← يمين' }}
            </template>
            <template #cell-c5="{ row }">
                <span
                    class="rounded-full border px-3 py-1 text-xs font-bold"
                    :class="
                        row.is_active
                            ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                            : 'border-white/10 bg-white/5 text-gray-500'
                    "
                >
                    {{ row.is_active ? 'مفعّلة' : 'معطّلة' }}
                </span>
            </template>
            <template #cell-c6="{ row }">
                <div class="flex items-center justify-end gap-2 text-xs font-bold">
                    <Link
                        :href="`/languages/${row.id}`"
                        class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                    >
                        عرض
                    </Link>
                    <Link
                        v-if="canCurate"
                        :href="`/languages/${row.id}/edit`"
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

        <IndexPagination :links="languages.links" />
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

interface LanguageRow {
    id: string;
    code: string;
    name_arabic: string;
    name_native: string;
    direction: 'rtl' | 'ltr';
    is_active: boolean;
}

const props = defineProps<{
    languages: Paginator<LanguageRow>;
    filters: { q: string; direction: 'rtl' | 'ltr' | null };
}>();

const columns: IndexColumn[] = [
    { key: 'c0', label: '', headerClass: 'w-12 px-5 py-4 text-center', cellClass: 'px-5 py-4 text-center' },
    {
        key: 'c1',
        label: 'الرمز',
        headerClass: 'px-5 py-4',
        cellClass: 'px-5 py-4 font-black text-emerald-400 uppercase',
    },
    { key: 'c2', label: 'الاسم بالعربية', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 font-bold text-white' },
    { key: 'c3', label: 'الاسم الأصلي', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c4', label: 'الاتجاه', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c5', label: 'الحالة', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c6', label: 'الإجراءات', headerClass: 'px-5 py-4 text-left', cellClass: 'px-5 py-4' },
];

const { allSelected, bulkDestroy, canBulkDelete, selected } = useBulkSelection(
    computed(() => props.languages.data),
    '/languages/bulk-destroy',
);

const { canCurate, canSoftDelete } = useResourceAuth();

const term = ref(props.filters.q);
const direction = ref(props.filters.direction ?? '');

const search = () =>
    router.get('/languages', { q: term.value, direction: direction.value }, { preserveState: true, replace: true });

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذه اللغة؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/languages/${id}`);
};
</script>
