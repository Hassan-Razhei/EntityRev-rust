<template>
    <AppLayout title="هيكلية التصنيفات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">هيكلية التصنيفات</h1>
                <p class="mt-1 text-xs font-bold text-gray-500 dark:text-zinc-400">
                    تنظيم المحتوى الرقمي وتصنيفه بشكل شجري
                </p>
            </div>
            <div class="flex items-center gap-3">
                <button
                    v-if="canBulkDelete && selected.length > 0"
                    type="button"
                    class="rounded-xl bg-red-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-red-500/20 transition hover:bg-red-500 active:scale-95"
                    @click="bulkDestroy('هل أنت متأكد من حذف التصنيفات المحددة؟')"
                >
                    حذف المحدد ({{ selected.length }})
                </button>
                <Link
                    v-if="canCurate"
                    href="/categories/create"
                    class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 dark:bg-emerald-700 dark:hover:bg-emerald-800"
                >
                    + إضافة تصنيف جديد
                </Link>
            </div>
        </div>

        <form
            role="search"
            aria-label="البحث في التصنيفات"
            class="mb-6 flex flex-col gap-3 sm:flex-row"
            :aria-busy="processing ? 'true' : undefined"
            @submit.prevent="search"
        >
            <label for="categories-search" class="sr-only">البحث في التصنيفات</label>
            <input
                id="categories-search"
                v-model="term"
                name="q"
                type="search"
                maxlength="100"
                placeholder="بحث في التصنيفات..."
                :aria-invalid="validationMessage ? 'true' : undefined"
                :aria-describedby="validationMessage ? 'categories-search-error' : undefined"
                class="w-full min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-600 focus:outline-none sm:min-w-64 dark:placeholder:text-zinc-400 dark:focus:ring-emerald-400"
            />
            <button
                type="submit"
                :disabled="processing"
                :aria-busy="processing ? 'true' : undefined"
                class="inline-flex w-full shrink-0 items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70 disabled:active:scale-100 sm:w-auto dark:bg-emerald-700 dark:hover:bg-emerald-800"
            >
                {{ processing ? 'جارٍ البحث...' : 'بحث' }}
            </button>
        </form>

        <p
            v-if="validationMessage"
            id="categories-search-error"
            role="alert"
            class="mb-6 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm font-medium text-red-500 dark:text-red-400"
        >
            {{ validationMessage }}
        </p>

        <div class="hidden md:block" data-test="categories-desktop">
            <IndexTable
                :columns="columns"
                :rows="categories.data"
                empty="لا توجد تصنيفات مطابقة."
                min-width-class="min-w-[36rem]"
            >
                <template #header-c0>
                    <label class="inline-flex h-11 w-11 cursor-pointer items-center justify-center">
                        <input
                            v-model="allSelected"
                            type="checkbox"
                            aria-label="تحديد كل التصنيفات في الصفحة"
                            class="h-5 w-5 rounded border-white/20 bg-black/40 accent-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none dark:focus-visible:ring-emerald-400"
                        />
                    </label>
                </template>
                <template #cell-c0="{ row }">
                    <label class="inline-flex h-11 w-11 cursor-pointer items-center justify-center">
                        <input
                            v-model="selected"
                            :value="row.id"
                            type="checkbox"
                            :aria-label="`تحديد ${row.name}`"
                            class="h-5 w-5 rounded border-white/20 bg-black/40 accent-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none dark:focus-visible:ring-emerald-400"
                        />
                    </label>
                </template>
                <template #cell-c1="{ row }">
                    <div class="flex items-center gap-3">
                        <span
                            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-sm font-black text-emerald-400"
                            :style="row.color ? { color: row.color } : undefined"
                        >
                            {{ row.icon || row.name.slice(0, 1) }}
                        </span>
                        <div class="min-w-0">
                            <p class="font-bold break-words text-white">{{ row.name }}</p>
                            <p class="text-xs break-all text-gray-500 dark:text-zinc-400">{{ row.slug }}</p>
                        </div>
                    </div>
                </template>
                <template #cell-c2="{ row }">
                    {{ row.parent?.name ?? '—' }}
                </template>
                <template #cell-c3="{ row }">
                    {{ row.depth }}
                </template>
                <template #cell-c4="{ row }">
                    {{ row.order_index }}
                </template>
                <template #cell-c5="{ row }">
                    <div class="flex flex-wrap items-center justify-end gap-1.5 text-xs font-bold">
                        <Link
                            :href="`/categories/${row.id}`"
                            class="rounded-lg border border-white/10 px-2.5 py-1.5 text-gray-300 transition hover:border-white/30"
                        >
                            عرض
                        </Link>
                        <Link
                            v-if="canCurate"
                            :href="`/categories/${row.id}/edit`"
                            class="rounded-lg border border-emerald-500/20 px-2.5 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                        >
                            تعديل
                        </Link>
                        <button
                            v-if="canSoftDelete"
                            type="button"
                            class="rounded-lg border border-red-500/20 px-2.5 py-1.5 text-red-400 transition hover:border-red-500/50"
                            @click="destroy(row.id)"
                        >
                            حذف
                        </button>
                    </div>
                </template>
            </IndexTable>
        </div>

        <div class="md:hidden" data-test="categories-mobile">
            <div
                v-if="categories.data.length === 0"
                role="status"
                class="rounded-2xl border border-white/10 bg-white/5 px-5 py-12 text-center text-sm text-gray-500 dark:text-zinc-400"
            >
                لا توجد تصنيفات مطابقة.
            </div>
            <ul v-else class="space-y-3" aria-label="قائمة التصنيفات">
                <li
                    v-for="row in categories.data"
                    :key="row.id"
                    class="rounded-2xl border border-white/10 bg-white/5 p-4"
                >
                    <div class="flex items-start gap-2">
                        <label class="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                            <input
                                v-model="selected"
                                :value="row.id"
                                type="checkbox"
                                :aria-label="`تحديد ${row.name}`"
                                class="h-5 w-5 rounded border-white/20 bg-black/40 accent-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none dark:focus-visible:ring-emerald-400"
                            />
                        </label>
                        <span
                            class="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-sm font-black text-emerald-400"
                            :style="row.color ? { color: row.color } : undefined"
                        >
                            {{ row.icon || row.name.slice(0, 1) }}
                        </span>
                        <div class="min-w-0 flex-1 pt-1">
                            <p class="font-bold break-words text-white">{{ row.name }}</p>
                            <p class="mt-0.5 text-xs break-all text-gray-500 dark:text-zinc-400">{{ row.slug }}</p>
                        </div>
                    </div>

                    <dl class="mt-3 grid grid-cols-3 gap-3 border-t border-white/5 pt-3 text-xs">
                        <div>
                            <dt class="text-gray-500 dark:text-zinc-400">التصنيف الأعلى</dt>
                            <dd class="mt-0.5 font-bold text-gray-300 dark:text-zinc-200">
                                {{ row.parent?.name ?? '—' }}
                            </dd>
                        </div>
                        <div>
                            <dt class="text-gray-500 dark:text-zinc-400">العمق</dt>
                            <dd class="mt-0.5 font-bold text-gray-300 dark:text-zinc-200">{{ row.depth }}</dd>
                        </div>
                        <div>
                            <dt class="text-gray-500 dark:text-zinc-400">الترتيب</dt>
                            <dd class="mt-0.5 font-bold text-gray-300 dark:text-zinc-200">{{ row.order_index }}</dd>
                        </div>
                    </dl>

                    <div class="mt-4 flex flex-wrap items-center justify-end gap-2 text-xs font-bold">
                        <Link
                            :href="`/categories/${row.id}`"
                            class="rounded-lg border border-white/10 px-3 py-2 text-gray-300 transition hover:border-white/30"
                        >
                            عرض
                        </Link>
                        <Link
                            v-if="canCurate"
                            :href="`/categories/${row.id}/edit`"
                            class="rounded-lg border border-emerald-500/20 px-3 py-2 text-emerald-400 transition hover:border-emerald-500/50"
                        >
                            تعديل
                        </Link>
                        <button
                            v-if="canSoftDelete"
                            type="button"
                            class="rounded-lg border border-red-500/20 px-3 py-2 text-red-400 transition hover:border-red-500/50"
                            @click="destroy(row.id)"
                        >
                            حذف
                        </button>
                    </div>
                </li>
            </ul>
        </div>

        <IndexPagination :links="categories.links" />
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import { useBulkSelection } from '../../composables/useBulkSelection';
import IndexTable from '../../components/shared/IndexTable.vue';
import IndexPagination from '../../components/shared/IndexPagination.vue';
import { useResourceAuth, type IndexColumn, type Paginator } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

const MAX_QUERY_LENGTH = 100;
const QUERY_TOO_LONG = 'كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.';

interface CategoryRow {
    id: string;
    name: string;
    slug: string;
    icon: string | null;
    color: string | null;
    depth: number;
    order_index: number;
    parent: { name: string } | null;
}

const props = defineProps<{
    categories: Paginator<CategoryRow>;
    filters: { q: string };
    validation_error?: string | null;
}>();

const columns: IndexColumn[] = [
    {
        key: 'c0',
        label: '',
        headerClass: 'w-12 px-2 py-4 text-center',
        cellClass: 'px-2 py-4 text-center',
    },
    { key: 'c1', label: 'اسم التصنيف', headerClass: 'px-3 py-4', cellClass: 'px-3 py-4' },
    { key: 'c2', label: 'التصنيف الأعلى', headerClass: 'px-3 py-4', cellClass: 'px-3 py-4 text-gray-400' },
    { key: 'c3', label: 'العمق', headerClass: 'px-3 py-4', cellClass: 'px-3 py-4 text-gray-400' },
    { key: 'c4', label: 'الترتيب', headerClass: 'px-3 py-4', cellClass: 'px-3 py-4 text-gray-400' },
    { key: 'c5', label: 'الإجراءات', headerClass: 'px-3 py-4 text-left', cellClass: 'px-3 py-4' },
];

const { allSelected, bulkDestroy, canBulkDelete, selected } = useBulkSelection(
    computed(() => props.categories.data),
    '/categories/bulk-destroy',
);

const { canCurate, canSoftDelete } = useResourceAuth();

const term = ref(props.filters.q);
const localError = ref('');
const serverError = ref(props.validation_error ?? '');
const processing = ref(false);

watch(
    () => props.filters.q,
    (q) => {
        term.value = q;
        localError.value = '';
    },
);

watch(
    () => props.validation_error,
    (message) => {
        serverError.value = message ?? '';
    },
);

const validationMessage = computed(() => localError.value || serverError.value);

const search = () => {
    if (processing.value) return;

    const q = term.value.trim();

    if (q.length > MAX_QUERY_LENGTH) {
        localError.value = QUERY_TOO_LONG;
        serverError.value = '';

        return;
    }

    localError.value = '';
    serverError.value = '';
    processing.value = true;

    router.get(
        '/categories',
        { q },
        {
            preserveState: true,
            replace: true,
            onFinish: () => {
                processing.value = false;
            },
        },
    );
};

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذا التصنيف؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/categories/${id}`);
};
</script>
