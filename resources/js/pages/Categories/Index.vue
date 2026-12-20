<template>
    <AppLayout title="هيكلية التصنيفات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">هيكلية التصنيفات</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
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
                    href="/categories/create"
                    class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
                >
                    + إضافة تصنيف جديد
                </Link>
            </div>
        </div>

        <form class="mb-6" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في التصنيفات..."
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
                        <th class="px-5 py-4">اسم التصنيف</th>
                        <th class="px-5 py-4">التصنيف الأعلى</th>
                        <th class="px-5 py-4">العمق</th>
                        <th class="px-5 py-4">الترتيب</th>
                        <th class="px-5 py-4 text-left">الإجراءات</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-white/5">
                    <tr v-for="category in categories.data" :key="category.id" class="transition hover:bg-white/5">
                        <td class="px-5 py-4 text-center">
                            <input
                                v-model="selected"
                                :value="category.id"
                                type="checkbox"
                                class="h-4 w-4 rounded border-white/20 bg-black/40 accent-emerald-500"
                            />
                        </td>
                        <td class="px-5 py-4">
                            <div class="flex items-center gap-3">
                                <span
                                    class="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-sm font-black text-emerald-400"
                                    :style="category.color ? { color: category.color } : undefined"
                                >
                                    {{ category.icon || category.name.slice(0, 1) }}
                                </span>
                                <div>
                                    <p class="font-bold text-white">{{ category.name }}</p>
                                    <p class="text-xs text-gray-500">{{ category.slug }}</p>
                                </div>
                            </div>
                        </td>
                        <td class="px-5 py-4 text-gray-400">{{ category.parent?.name ?? '—' }}</td>
                        <td class="px-5 py-4 text-gray-400">{{ category.depth }}</td>
                        <td class="px-5 py-4 text-gray-400">{{ category.order_index }}</td>
                        <td class="px-5 py-4">
                            <div class="flex items-center justify-end gap-2 text-xs font-bold">
                                <Link
                                    :href="`/categories/${category.id}`"
                                    class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                                >
                                    عرض
                                </Link>
                                <Link
                                    :href="`/categories/${category.id}/edit`"
                                    class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                                >
                                    تعديل
                                </Link>
                                <button
                                    type="button"
                                    class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                                    @click="destroy(category.id)"
                                >
                                    حذف
                                </button>
                            </div>
                        </td>
                    </tr>
                    <tr v-if="categories.data.length === 0">
                        <td colspan="6" class="px-5 py-12 text-center text-gray-500">لا توجد تصنيفات مطابقة.</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <nav class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <template v-for="(link, index) in categories.links" :key="index">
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
    categories: Paginator<CategoryRow>;
    filters: { q: string };
}>();

const { allSelected, bulkDestroy, canBulkDelete, selected } = useBulkSelection(
    computed(() => props.categories.data),
    '/categories/bulk-destroy',
);

const term = ref(props.filters.q);

const search = () => router.get('/categories', { q: term.value }, { preserveState: true, replace: true });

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
