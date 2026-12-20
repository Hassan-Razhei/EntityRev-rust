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
                href="/books/create"
                class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
            >
                + إضافة كتاب جديد
            </Link>
        </div>

        <form class="mb-6" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في عناوين الكتب وأرقام الإيداع والمؤلفين..."
                class="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
        </form>

        <div class="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            <table class="w-full text-right text-sm">
                <thead class="border-b border-white/10 bg-black/20 text-xs tracking-wider text-gray-500 uppercase">
                    <tr>
                        <th class="px-5 py-4">الكتاب</th>
                        <th class="px-5 py-4">المؤلف</th>
                        <th class="px-5 py-4">الحالة</th>
                        <th class="px-5 py-4">المجلدات</th>
                        <th class="px-5 py-4">الصفحات</th>
                        <th class="px-5 py-4 text-left">الإجراءات</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-white/5">
                    <tr v-for="book in books.data" :key="book.id" class="transition hover:bg-white/5">
                        <td class="px-5 py-4">
                            <div class="flex items-center gap-3">
                                <span
                                    class="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-sm font-black text-emerald-400"
                                >
                                    {{ book.title.slice(0, 1) }}
                                </span>
                                <div class="min-w-0">
                                    <p class="truncate font-bold text-white">{{ book.title }}</p>
                                    <p class="truncate text-xs text-gray-500">{{ book.subtitle ?? book.slug }}</p>
                                </div>
                            </div>
                        </td>
                        <td class="px-5 py-4 text-gray-400">{{ book.author ?? '—' }}</td>
                        <td class="px-5 py-4">
                            <span
                                class="rounded-full border px-3 py-1 text-xs font-bold"
                                :class="statusClasses[book.status] ?? 'border-white/10 text-gray-500'"
                            >
                                {{ statusLabels[book.status] ?? book.status }}
                            </span>
                        </td>
                        <td class="px-5 py-4 text-gray-400">{{ book.volumes_count }}</td>
                        <td class="px-5 py-4 text-gray-400">{{ book.pages_count }}</td>
                        <td class="px-5 py-4">
                            <div class="flex items-center justify-end gap-2 text-xs font-bold">
                                <Link
                                    :href="`/books/${book.id}`"
                                    class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                                >
                                    عرض
                                </Link>
                                <Link
                                    :href="`/books/${book.id}/edit`"
                                    class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                                >
                                    تعديل
                                </Link>
                                <button
                                    type="button"
                                    class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                                    @click="destroy(book.id)"
                                >
                                    حذف
                                </button>
                            </div>
                        </td>
                    </tr>
                    <tr v-if="books.data.length === 0">
                        <td colspan="6" class="px-5 py-12 text-center text-gray-500">لا توجد كتب مطابقة.</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <nav class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <template v-for="(link, index) in books.links" :key="index">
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
    books: Paginator<BookRow>;
    filters: { q: string };
}>();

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
