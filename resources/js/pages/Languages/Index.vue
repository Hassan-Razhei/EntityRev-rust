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
                v-model="direction"
                class="w-56 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            >
                <option value="">كل الاتجاهات</option>
                <option value="rtl">من اليمين إلى اليسار</option>
                <option value="ltr">من اليسار إلى اليمين</option>
            </select>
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
                        <th class="px-5 py-4">الرمز</th>
                        <th class="px-5 py-4">الاسم بالعربية</th>
                        <th class="px-5 py-4">الاسم الأصلي</th>
                        <th class="px-5 py-4">الاتجاه</th>
                        <th class="px-5 py-4">الحالة</th>
                        <th class="px-5 py-4 text-left">الإجراءات</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-white/5">
                    <tr v-for="language in languages.data" :key="language.id" class="transition hover:bg-white/5">
                        <td class="px-5 py-4 text-center">
                            <input
                                v-model="selected"
                                :value="language.id"
                                type="checkbox"
                                class="h-4 w-4 rounded border-white/20 bg-black/40 accent-emerald-500"
                            />
                        </td>
                        <td class="px-5 py-4 font-black text-emerald-400 uppercase">{{ language.code }}</td>
                        <td class="px-5 py-4 font-bold text-white">{{ language.name_arabic }}</td>
                        <td class="px-5 py-4 text-gray-400">{{ language.name_native }}</td>
                        <td class="px-5 py-4 text-gray-400">
                            {{ language.direction === 'rtl' ? 'يمين ← يسار' : 'يسار ← يمين' }}
                        </td>
                        <td class="px-5 py-4">
                            <span
                                class="rounded-full border px-3 py-1 text-xs font-bold"
                                :class="
                                    language.is_active
                                        ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                                        : 'border-white/10 bg-white/5 text-gray-500'
                                "
                            >
                                {{ language.is_active ? 'مفعّلة' : 'معطّلة' }}
                            </span>
                        </td>
                        <td class="px-5 py-4">
                            <div class="flex items-center justify-end gap-2 text-xs font-bold">
                                <Link
                                    :href="`/languages/${language.id}`"
                                    class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                                >
                                    عرض
                                </Link>
                                <Link
                                    :href="`/languages/${language.id}/edit`"
                                    class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                                >
                                    تعديل
                                </Link>
                                <button
                                    type="button"
                                    class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                                    @click="destroy(language.id)"
                                >
                                    حذف
                                </button>
                            </div>
                        </td>
                    </tr>
                    <tr v-if="languages.data.length === 0">
                        <td colspan="7" class="px-5 py-12 text-center text-gray-500">لا توجد لغات مطابقة.</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <nav class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <template v-for="(link, index) in languages.links" :key="index">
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

interface LanguageRow {
    id: string;
    code: string;
    name_arabic: string;
    name_native: string;
    direction: 'rtl' | 'ltr';
    is_active: boolean;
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
    languages: Paginator<LanguageRow>;
    filters: { q: string; direction: 'rtl' | 'ltr' | null };
}>();

const { allSelected, bulkDestroy, canBulkDelete, selected } = useBulkSelection(
    computed(() => props.languages.data),
    '/languages/bulk-destroy',
);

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
