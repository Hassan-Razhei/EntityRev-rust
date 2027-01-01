<template>
    <AppLayout title="المخطوطات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-amber-400">المخطوطات</h1>
                <p class="mt-1 text-xs font-bold text-gray-500 dark:text-zinc-400">
                    إدارة النسخ الخطية ووصفها الكوديكولوجي
                </p>
            </div>
            <Link
                v-if="canCurate"
                href="/manuscripts/create"
                class="inline-flex min-h-12 items-center justify-center rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none active:scale-95 dark:bg-emerald-700 dark:hover:bg-emerald-800 dark:focus-visible:ring-emerald-400"
            >
                + إضافة مخطوطة جديدة
            </Link>
        </div>

        <form
            role="search"
            aria-label="البحث في المخطوطات"
            class="mb-6 flex flex-wrap gap-3"
            :aria-busy="processing ? 'true' : undefined"
            @submit.prevent="search"
        >
            <label for="manuscripts-search" class="sr-only">البحث في المخطوطات</label>
            <input
                id="manuscripts-search"
                v-model="term"
                name="q"
                type="search"
                maxlength="100"
                placeholder="بحث في العناوين والنُسّاخ والدار ورقم الرف..."
                :aria-invalid="validationMessage ? 'true' : undefined"
                :aria-describedby="validationMessage ? 'manuscripts-search-error' : undefined"
                class="w-full min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-600 focus:outline-none sm:min-w-64 dark:placeholder:text-zinc-400 dark:focus:ring-emerald-400"
            />
            <label for="manuscripts-status" class="sr-only">تصفية حسب الحالة</label>
            <select
                id="manuscripts-status"
                v-model="status"
                name="status"
                :disabled="processing"
                class="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-600 focus:outline-none disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto dark:focus:ring-emerald-400"
                @change="search"
            >
                <option value="">كل الحالات</option>
                <option v-for="option in statuses" :key="option.value" :value="option.value">
                    {{ option.label }}
                </option>
            </select>
            <button
                type="submit"
                :disabled="processing"
                :aria-busy="processing ? 'true' : undefined"
                class="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none active:scale-95 disabled:cursor-not-allowed disabled:opacity-70 disabled:active:scale-100 sm:flex-none dark:bg-emerald-700 dark:hover:bg-emerald-800 dark:focus-visible:ring-emerald-400"
            >
                {{ processing ? 'جارٍ البحث...' : 'بحث' }}
            </button>
            <button
                type="button"
                :disabled="processing"
                class="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-white/10 px-4 py-3 text-xs font-bold text-gray-400 transition hover:border-white/30 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70 sm:flex-none dark:focus-visible:ring-emerald-400"
                @click="reset"
            >
                إعادة تعيين
            </button>
        </form>

        <p
            v-if="validationMessage"
            id="manuscripts-search-error"
            role="alert"
            class="mb-6 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm font-medium text-red-500 dark:text-red-400"
        >
            {{ validationMessage }}
        </p>

        <div class="hidden xl:block" data-test="manuscripts-desktop">
            <IndexTable
                :columns="columns"
                :rows="manuscripts.data"
                empty="لا توجد مخطوطات مطابقة."
                min-width-class="min-w-[44rem]"
            >
                <template #cell-c0="{ row }">
                    {{ formatSerial(row.serial_number) }}
                </template>
                <template #cell-c1="{ row }">
                    <p class="font-bold break-words text-white">{{ row.title }}</p>
                    <p class="text-xs break-words text-gray-500 dark:text-zinc-400">
                        {{ row.original_title ?? row.slug }}
                    </p>
                </template>
                <template #cell-c2="{ row }">
                    {{ row.scribe ?? '—' }}
                </template>
                <template #cell-c3="{ row }">
                    {{ row.repository ?? '—' }}
                    <span v-if="row.shelf_mark" class="block text-xs text-gray-500 dark:text-zinc-400">
                        {{ row.shelf_mark }}
                    </span>
                </template>
                <template #cell-c4="{ row }">
                    {{ row.pages_count }}
                </template>
                <template #cell-c5="{ row }">
                    <span
                        class="rounded-full border px-3 py-1 text-xs font-bold"
                        :class="statusClasses[row.status] ?? 'border-white/10 text-gray-500 dark:text-zinc-400'"
                    >
                        {{ statusLabel(row.status) }}
                    </span>
                </template>
                <template #cell-c6="{ row }">
                    <div class="flex flex-wrap items-center justify-end gap-1.5 text-xs font-bold">
                        <Link
                            :href="`/reader/manuscript/${row.slug}`"
                            :class="[actionClass, 'border-sky-500/20 text-sky-400 hover:border-sky-500/50']"
                        >
                            قراءة
                        </Link>
                        <Link
                            :href="`/manuscripts/${row.id}/viewer`"
                            :class="[actionClass, 'border-indigo-500/20 text-indigo-400 hover:border-indigo-500/50']"
                            title="فتح العارض ومقارنة النسخ"
                        >
                            العارض
                        </Link>
                        <Link
                            v-if="canAccessStudio"
                            :href="`/studio/manuscript/${row.slug}`"
                            :class="[actionClass, 'border-amber-500/20 text-amber-400 hover:border-amber-500/50']"
                        >
                            الاستوديو
                        </Link>
                        <Link
                            :href="`/manuscripts/${row.id}`"
                            :class="[actionClass, 'border-white/10 text-gray-300 hover:border-white/30']"
                        >
                            عرض
                        </Link>
                        <Link
                            v-if="canCurate"
                            :href="`/manuscripts/${row.id}/edit`"
                            :class="[actionClass, 'border-emerald-500/20 text-emerald-400 hover:border-emerald-500/50']"
                        >
                            تعديل
                        </Link>
                        <button
                            v-if="canSoftDelete"
                            type="button"
                            :class="[actionClass, 'border-red-500/20 text-red-400 hover:border-red-500/50']"
                            @click="destroy(row.id)"
                        >
                            حذف
                        </button>
                    </div>
                </template>
            </IndexTable>
        </div>

        <div class="xl:hidden" data-test="manuscripts-mobile">
            <div
                v-if="manuscripts.data.length === 0"
                role="status"
                class="rounded-2xl border border-white/10 bg-white/5 px-5 py-12 text-center text-sm text-gray-500 dark:text-zinc-400"
            >
                لا توجد مخطوطات مطابقة.
            </div>
            <ul v-else class="space-y-3" aria-label="قائمة المخطوطات">
                <li
                    v-for="row in manuscripts.data"
                    :key="row.id"
                    class="rounded-2xl border border-white/10 bg-white/5 p-4"
                >
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="font-mono text-xs font-bold text-gray-400 dark:text-zinc-400">
                                {{ formatSerial(row.serial_number) }}
                            </span>
                            <span
                                class="rounded-full border px-2.5 py-0.5 text-xs font-bold"
                                :class="statusClasses[row.status] ?? 'border-white/10 text-gray-500 dark:text-zinc-400'"
                            >
                                {{ statusLabel(row.status) }}
                            </span>
                        </div>
                        <p class="mt-2 font-bold break-words text-white">{{ row.title }}</p>
                        <p class="mt-0.5 text-xs break-words text-gray-500 dark:text-zinc-400">
                            {{ row.original_title ?? row.slug }}
                        </p>
                    </div>

                    <dl class="mt-3 grid grid-cols-2 gap-3 border-t border-white/5 pt-3 text-xs sm:grid-cols-3">
                        <div>
                            <dt class="text-gray-500 dark:text-zinc-400">الناسخ</dt>
                            <dd class="mt-0.5 font-bold break-words text-gray-300 dark:text-zinc-200">
                                {{ row.scribe ?? '—' }}
                            </dd>
                        </div>
                        <div>
                            <dt class="text-gray-500 dark:text-zinc-400">المصدر</dt>
                            <dd class="mt-0.5 font-bold break-words text-gray-300 dark:text-zinc-200">
                                {{ row.repository ?? '—' }}
                                <span
                                    v-if="row.shelf_mark"
                                    class="block text-xs font-normal text-gray-500 dark:text-zinc-400"
                                >
                                    {{ row.shelf_mark }}
                                </span>
                            </dd>
                        </div>
                        <div>
                            <dt class="text-gray-500 dark:text-zinc-400">الصفحات</dt>
                            <dd class="mt-0.5 font-bold text-gray-300 dark:text-zinc-200">{{ row.pages_count }}</dd>
                        </div>
                    </dl>

                    <div class="mt-4 flex flex-wrap items-center justify-end gap-2 text-xs font-bold">
                        <Link
                            :href="`/reader/manuscript/${row.slug}`"
                            :class="[cardActionClass, 'border-sky-500/20 text-sky-400 hover:border-sky-500/50']"
                        >
                            قراءة
                        </Link>
                        <Link
                            :href="`/manuscripts/${row.id}/viewer`"
                            :class="[
                                cardActionClass,
                                'border-indigo-500/20 text-indigo-400 hover:border-indigo-500/50',
                            ]"
                            title="فتح العارض ومقارنة النسخ"
                        >
                            العارض
                        </Link>
                        <Link
                            v-if="canAccessStudio"
                            :href="`/studio/manuscript/${row.slug}`"
                            :class="[cardActionClass, 'border-amber-500/20 text-amber-400 hover:border-amber-500/50']"
                        >
                            الاستوديو
                        </Link>
                        <Link
                            :href="`/manuscripts/${row.id}`"
                            :class="[cardActionClass, 'border-white/10 text-gray-300 hover:border-white/30']"
                        >
                            عرض
                        </Link>
                        <Link
                            v-if="canCurate"
                            :href="`/manuscripts/${row.id}/edit`"
                            :class="[
                                cardActionClass,
                                'border-emerald-500/20 text-emerald-400 hover:border-emerald-500/50',
                            ]"
                        >
                            تعديل
                        </Link>
                        <button
                            v-if="canSoftDelete"
                            type="button"
                            :class="[cardActionClass, 'border-red-500/20 text-red-400 hover:border-red-500/50']"
                            @click="destroy(row.id)"
                        >
                            حذف
                        </button>
                    </div>
                </li>
            </ul>
        </div>

        <IndexPagination :links="manuscripts.links" />
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import IndexTable from '../../components/shared/IndexTable.vue';
import IndexPagination from '../../components/shared/IndexPagination.vue';
import { useResourceAuth, type IndexColumn, type Paginator } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

const MAX_QUERY_LENGTH = 100;
const QUERY_TOO_LONG = 'كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.';

const actionClass =
    'inline-flex items-center justify-center rounded-lg border px-2.5 py-1.5 transition focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none dark:focus-visible:ring-emerald-400';
const cardActionClass =
    'inline-flex min-h-11 items-center justify-center rounded-lg border px-3 py-2 transition focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none dark:focus-visible:ring-emerald-400';

interface StatusOption {
    value: string;
    label: string;
}

interface ManuscriptRow {
    id: string;
    serial_number: number;
    title: string;
    original_title: string | null;
    slug: string;
    scribe: string | null;
    repository: string | null;
    shelf_mark: string | null;
    pages_count: number;
    status: string;
}

interface PageProps {
    [key: string]: unknown;
    auth?: { user?: { can?: { access_studio?: boolean } } | null };
}

const page = usePage<PageProps>();
const canAccessStudio = computed(() => Boolean(page.props.auth?.user?.can?.access_studio));

const props = defineProps<{
    manuscripts: Paginator<ManuscriptRow>;
    filters: { q: string; status: string | null };
    validation_error?: string | null;
    statuses: StatusOption[];
}>();

const columns: IndexColumn[] = [
    {
        key: 'c0',
        label: 'المسلسل',
        headerClass: 'px-3 py-4',
        cellClass: 'px-3 py-4 font-mono text-xs font-bold text-gray-400',
    },
    { key: 'c1', label: 'المخطوطة', headerClass: 'px-3 py-4', cellClass: 'px-3 py-4' },
    { key: 'c2', label: 'الناسخ', headerClass: 'px-3 py-4', cellClass: 'px-3 py-4 text-gray-400' },
    { key: 'c3', label: 'المصدر', headerClass: 'px-3 py-4', cellClass: 'px-3 py-4 text-gray-400' },
    { key: 'c4', label: 'الصفحات', headerClass: 'px-3 py-4', cellClass: 'px-3 py-4 text-gray-400' },
    { key: 'c5', label: 'الحالة', headerClass: 'px-3 py-4', cellClass: 'px-3 py-4' },
    { key: 'c6', label: 'الإجراءات', headerClass: 'px-3 py-4 text-left', cellClass: 'px-3 py-4' },
];

const statusClasses: Record<string, string> = {
    draft: 'border-white/10 bg-white/5 text-gray-400',
    typeset: 'border-sky-500/20 bg-sky-500/10 text-sky-400',
    collated: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
    edited: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
    published: 'border-teal-500/20 bg-teal-500/10 text-teal-400',
};

const { canCurate, canSoftDelete } = useResourceAuth();

const term = ref(props.filters.q);
const status = ref(props.filters.status ?? '');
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
    () => props.filters.status,
    (value) => {
        status.value = value ?? '';
    },
);

watch(
    () => props.validation_error,
    (message) => {
        serverError.value = message ?? '';
    },
);

const validationMessage = computed(() => localError.value || serverError.value);

const statusLabel = (value: string) => props.statuses.find((option) => option.value === value)?.label ?? value;

const formatSerial = (value: number) => `#${String(value).padStart(5, '0')}`;

const search = () => {
    if (processing.value) return;

    const q = term.value.trim();

    if ([...q].length > MAX_QUERY_LENGTH) {
        localError.value = QUERY_TOO_LONG;
        serverError.value = '';

        return;
    }

    localError.value = '';
    serverError.value = '';
    processing.value = true;

    const params: Record<string, string> = {};
    if (q) params.q = q;
    if (status.value) params.status = status.value;

    router.get('/manuscripts', params, {
        preserveState: true,
        replace: true,
        onFinish: () => {
            processing.value = false;
        },
    });
};

const reset = () => {
    term.value = '';
    status.value = '';
    search();
};

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذه المخطوطة؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/manuscripts/${id}`);
};
</script>
