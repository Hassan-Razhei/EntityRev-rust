<template>
    <AppLayout title="السلاسل">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">السلاسل</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
                    مجموعات الأعمال المرتبة تحت سلسلة واحدة
                </p>
            </div>
            <div class="flex items-center gap-3">
                <button
                    v-if="canBulkDelete && selected.length > 0"
                    type="button"
                    class="rounded-xl bg-red-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-red-500/20 transition hover:bg-red-500 active:scale-95"
                    @click="bulkDestroy('هل أنت متأكد من حذف السلاسل المحددة؟')"
                >
                    حذف المحدد ({{ selected.length }})
                </button>
                <Link
                    href="/series/create"
                    class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
                >
                    + إضافة سلسلة
                </Link>
            </div>
        </div>

        <form class="mb-6" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في السلاسل..."
                class="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
        </form>

        <div class="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            <table class="w-full text-right text-sm">
                <thead class="border-b border-white/10 bg-black/20 text-xs tracking-wider text-gray-500 uppercase">
                    <tr>
                        <th class="w-12 px-5 py-4 text-center">
                            <input
                                v-model="allSelected"
                                type="checkbox"
                                class="h-4 w-4 rounded border-white/20 bg-black/40 accent-emerald-500"
                            />
                        </th>
                        <th class="px-5 py-4">السلسلة</th>
                        <th class="px-5 py-4">العالم</th>
                        <th class="px-5 py-4">الترتيب</th>
                        <th class="px-5 py-4">العناصر</th>
                        <th class="px-5 py-4 text-left">الإجراءات</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-white/5">
                    <tr v-for="item in series.data" :key="item.id" class="transition hover:bg-white/5">
                        <td class="px-5 py-4 text-center">
                            <input
                                v-model="selected"
                                :value="item.id"
                                type="checkbox"
                                class="h-4 w-4 rounded border-white/20 bg-black/40 accent-emerald-500"
                            />
                        </td>
                        <td class="px-5 py-4">
                            <p class="font-bold text-white">{{ item.title }}</p>
                            <p class="text-xs text-gray-500">{{ item.slug ?? '—' }}</p>
                        </td>
                        <td class="px-5 py-4 text-gray-400">{{ item.author?.full_name ?? '—' }}</td>
                        <td class="px-5 py-4 text-gray-400">{{ item.order_column }}</td>
                        <td class="px-5 py-4 text-gray-400">{{ item.items_count }}</td>
                        <td class="px-5 py-4">
                            <div class="flex items-center justify-end gap-2 text-xs font-bold">
                                <Link
                                    :href="`/series/${item.id}`"
                                    class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                                >
                                    عرض
                                </Link>
                                <Link
                                    :href="`/series/${item.id}/edit`"
                                    class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                                >
                                    تعديل
                                </Link>
                                <button
                                    type="button"
                                    class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                                    @click="destroy(item.id)"
                                >
                                    حذف
                                </button>
                            </div>
                        </td>
                    </tr>
                    <tr v-if="series.data.length === 0">
                        <td colspan="6" class="px-5 py-12 text-center text-gray-500">لا توجد سلاسل مطابقة.</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <nav class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <template v-for="(link, index) in series.links" :key="index">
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
import { computed, ref } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import { useBulkSelection } from '../../composables/useBulkSelection';
import AppLayout from '../../layouts/AppLayout.vue';

interface SeriesRow {
    id: string;
    title: string;
    slug: string | null;
    order_column: number;
    items_count: number;
    author: { id: string; full_name: string } | null;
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
    series: Paginator<SeriesRow>;
    filters: { q: string };
}>();

const { allSelected, bulkDestroy, canBulkDelete, selected } = useBulkSelection(
    computed(() => props.series.data),
    '/series/bulk-destroy',
);

const term = ref(props.filters.q);

const search = () => router.get('/series', { q: term.value }, { preserveState: true, replace: true });

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذه السلسلة؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/series/${id}`);
};
</script>
