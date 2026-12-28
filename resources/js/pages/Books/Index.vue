<template>
    <AppLayout title="الكتب">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">الكتب</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
                    إدارة الأوعية الببليوغرافية وبياناتها
                </p>
            </div>
            <Link
                v-if="canCurate"
                href="/books/create"
                class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
            >
                + إضافة كتاب جديد
            </Link>
        </div>

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في عناوين الكتب وأرقام الإيداع والمؤلفين..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <button
                type="submit"
                class="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 active:scale-95"
            >
                بحث
            </button>
        </form>

        <IndexTable :columns="columns" :rows="books.data" empty="لا توجد كتب مطابقة.">
            <template #cell-c0="{ row }">
                <div class="flex items-center gap-3">
                    <span
                        class="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-sm font-black text-emerald-400"
                    >
                        {{ row.title.slice(0, 1) }}
                    </span>
                    <div class="min-w-0">
                        <p class="truncate font-bold text-white">{{ row.title }}</p>
                        <p class="truncate text-xs text-gray-500">{{ row.subtitle ?? row.slug }}</p>
                    </div>
                </div>
            </template>
            <template #cell-c1="{ row }">
                {{ row.author ?? '—' }}
            </template>
            <template #cell-c2="{ row }">
                <span
                    class="rounded-full border px-3 py-1 text-xs font-bold"
                    :class="statusClasses[row.status] ?? 'border-white/10 text-gray-500'"
                >
                    {{ statusLabels[row.status] ?? row.status }}
                </span>
            </template>
            <template #cell-c3="{ row }">
                {{ row.volumes_count }}
            </template>
            <template #cell-c4="{ row }">
                {{ row.pages_count }}
            </template>
            <template #cell-c5="{ row }">
                <div class="flex items-center justify-end gap-2 text-xs font-bold">
                    <Link
                        :href="`/reader/book/${row.slug}`"
                        class="rounded-lg border border-sky-500/20 px-3 py-1.5 text-sky-400 transition hover:border-sky-500/50"
                    >
                        قراءة
                    </Link>
                    <Link
                        v-if="canAccessStudio"
                        :href="`/studio/book/${row.slug}`"
                        class="rounded-lg border border-amber-500/20 px-3 py-1.5 text-amber-400 transition hover:border-amber-500/50"
                    >
                        الاستوديو
                    </Link>
                    <Link
                        :href="`/books/${row.id}`"
                        class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                    >
                        عرض
                    </Link>
                    <Link
                        v-if="canCurate"
                        :href="`/books/${row.id}/edit`"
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

        <IndexPagination :links="books.links" />
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import IndexTable from '../../components/shared/IndexTable.vue';
import IndexPagination from '../../components/shared/IndexPagination.vue';
import { useResourceAuth, type IndexColumn, type Paginator } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface BookRow {
    id: string;
    title: string;
    subtitle: string | null;
    slug: string;
    author: string | null;
    status: string;
    volumes_count: number;
    pages_count: number;
}

interface PageProps {
    [key: string]: unknown;
    auth?: { user?: { can?: { access_studio?: boolean } } | null };
}

const page = usePage<PageProps>();
const canAccessStudio = computed(() => Boolean(page.props.auth?.user?.can?.access_studio));

const props = defineProps<{
    books: Paginator<BookRow>;
    filters: { q: string };
}>();

const columns: IndexColumn[] = [
    { key: 'c0', label: 'الكتاب', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c1', label: 'المؤلف', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c2', label: 'الحالة', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c3', label: 'المجلدات', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c4', label: 'الصفحات', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c5', label: 'الإجراءات', headerClass: 'px-5 py-4 text-left', cellClass: 'px-5 py-4' },
];

const statusLabels: Record<string, string> = {
    draft: 'مسودة',
    transcribed: 'مفرّغ',
    verified: 'موثّق',
    revised: 'مراجع',
    curriculum: 'منهجي',
    scholarly: 'بحثي',
    published: 'منشور',
};

const statusClasses: Record<string, string> = {
    draft: 'border-white/10 bg-white/5 text-gray-400',
    transcribed: 'border-sky-500/20 bg-sky-500/10 text-sky-400',
    verified: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
    revised: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
    curriculum: 'border-violet-500/20 bg-violet-500/10 text-violet-400',
    scholarly: 'border-purple-500/20 bg-purple-500/10 text-purple-400',
    published: 'border-teal-500/20 bg-teal-500/10 text-teal-400',
};

const { canCurate, canSoftDelete } = useResourceAuth();

const term = ref(props.filters.q);

const search = () => router.get('/books', { q: term.value }, { preserveState: true, replace: true });

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذا الكتاب؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/books/${id}`);
};
</script>
