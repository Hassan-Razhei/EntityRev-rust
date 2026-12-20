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
                href="/collections/create"
                class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
            >
                + إضافة مجموعة
            </Link>
        </div>

        <form class="mb-6" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في المجموعات..."
                class="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
        </form>

        <div class="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            <table class="w-full text-right text-sm">
                <thead class="border-b border-white/10 bg-black/20 text-xs tracking-wider text-gray-500 uppercase">
                    <tr>
                        <th class="px-5 py-4">المجموعة</th>
                        <th class="px-5 py-4">المالك</th>
                        <th class="px-5 py-4">الظهور</th>
                        <th class="px-5 py-4">العناصر</th>
                        <th class="px-5 py-4 text-left">الإجراءات</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-white/5">
                    <tr v-for="collection in collections.data" :key="collection.id" class="transition hover:bg-white/5">
                        <td class="px-5 py-4">
                            <p class="font-bold text-white">{{ collection.name }}</p>
                            <p class="text-xs text-gray-500">{{ collection.slug ?? '—' }}</p>
                        </td>
                        <td class="px-5 py-4 text-gray-400">{{ collection.user?.name ?? '—' }}</td>
                        <td class="px-5 py-4">
                            <span
                                v-if="collection.is_public"
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                            >
                                عامة
                            </span>
                            <span
                                v-else
                                class="rounded-full border border-white/10 px-3 py-1 text-xs font-bold text-gray-500"
                            >
                                خاصة
                            </span>
                        </td>
                        <td class="px-5 py-4 text-gray-400">{{ collection.items_count }}</td>
                        <td class="px-5 py-4">
                            <div class="flex items-center justify-end gap-2 text-xs font-bold">
                                <Link
                                    :href="`/collections/${collection.id}`"
                                    class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                                >
                                    عرض
                                </Link>
                                <Link
                                    :href="`/collections/${collection.id}/edit`"
                                    class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                                >
                                    تعديل
                                </Link>
                                <button
                                    type="button"
                                    class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                                    @click="destroy(collection.id)"
                                >
                                    حذف
                                </button>
                            </div>
                        </td>
                    </tr>
                    <tr v-if="collections.data.length === 0">
                        <td colspan="5" class="px-5 py-12 text-center text-gray-500">لا توجد مجموعات مطابقة.</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <nav class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <template v-for="(link, index) in collections.links" :key="index">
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
import { ref } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import AppLayout from '../../layouts/AppLayout.vue';

interface CollectionRow {
    id: string;
    name: string;
    slug: string | null;
    is_public: boolean;
    items_count: number;
    user: { id: string; name: string } | null;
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
    collections: Paginator<CollectionRow>;
    filters: { q: string };
}>();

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
