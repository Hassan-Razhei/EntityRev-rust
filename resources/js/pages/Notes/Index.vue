<template>
    <AppLayout title="الملاحظات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">الملاحظات</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
                    ملاحظات بحثية وتظليلات على النصوص
                </p>
            </div>
            <Link
                v-if="canCreate"
                href="/notes/create"
                class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
            >
                + إضافة ملاحظة جديدة
            </Link>
        </div>

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في الملاحظات..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <select
                @change="search"
                v-model="color"
                class="w-56 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            >
                <option value="">كل الألوان</option>
                <option v-for="option in colorOptions" :key="option.value" :value="option.value">
                    {{ option.label }}
                </option>
            </select>
            <button
                type="submit"
                class="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 active:scale-95"
            >
                بحث
            </button>
        </form>

        <div class="space-y-3">
            <article
                v-for="note in notes.data"
                :key="note.id"
                class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-emerald-500/20"
            >
                <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="flex items-center gap-3">
                        <span
                            class="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/10 text-xs font-black text-emerald-400"
                        >
                            {{ note.user?.name?.slice(0, 1) ?? '؟' }}
                        </span>
                        <div>
                            <p class="text-sm font-black text-white">{{ note.user?.name ?? 'مستخدم محذوف' }}</p>
                            <p class="text-xs text-gray-500">{{ formatDate(note.created_at) }}</p>
                        </div>
                    </div>

                    <div class="flex items-center gap-2 text-xs font-bold">
                        <span
                            class="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-gray-300"
                        >
                            <span
                                class="h-2.5 w-2.5 rounded-full"
                                :style="{ backgroundColor: colorHex(note.highlight_color) }"
                            />
                            {{ colorLabel(note.highlight_color) }}
                        </span>
                        <span
                            v-if="note.is_private"
                            class="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-amber-400"
                        >
                            خاصة
                        </span>
                    </div>
                </div>

                <p class="mt-4 line-clamp-3 text-sm leading-relaxed text-gray-300">{{ note.content }}</p>
                <blockquote
                    v-if="note.highlight_text"
                    class="mt-3 border-r-2 border-emerald-500/40 bg-black/20 px-4 py-2 text-sm text-gray-400"
                >
                    {{ note.highlight_text }}
                </blockquote>

                <div
                    class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4 text-xs"
                >
                    <span class="text-gray-500">
                        على: <span class="font-bold text-gray-300">{{ note.entity?.title ?? 'كيان محذوف' }}</span>
                    </span>
                    <div class="flex items-center gap-2 font-bold">
                        <Link
                            :href="`/notes/${note.id}`"
                            class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                        >
                            عرض
                        </Link>
                        <Link
                            v-if="canManage(note)"
                            :href="`/notes/${note.id}/edit`"
                            class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                        >
                            تعديل
                        </Link>
                        <button
                            v-if="canManage(note)"
                            type="button"
                            class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                            @click="destroy(note.id)"
                        >
                            حذف
                        </button>
                    </div>
                </div>
            </article>

            <p
                v-if="notes.data.length === 0"
                class="rounded-2xl border border-white/10 bg-white/5 px-5 py-12 text-center text-gray-500"
            >
                لا توجد ملاحظات مطابقة.
            </p>
        </div>

        <IndexPagination :links="notes.links" />
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import IndexPagination from '../../components/shared/IndexPagination.vue';
import { useResourceAuth, type Paginator } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface NoteRow {
    id: string;
    content: string;
    highlight_text: string | null;
    highlight_color: string;
    is_private: boolean;
    user_id: string;
    created_at: string;
    user: { name: string } | null;
    entity: { title: string } | null;
}

const props = defineProps<{
    notes: Paginator<NoteRow>;
    filters: { q: string; highlight_color: string | null };
}>();

const colorOptions = [
    { value: 'yellow', label: 'أصفر' },
    { value: 'green', label: 'أخضر' },
    { value: 'blue', label: 'أزرق' },
    { value: 'pink', label: 'وردي' },
    { value: 'orange', label: 'برتقالي' },
    { value: 'purple', label: 'بنفسجي' },
];

const colorHex = (value: string) =>
    ({
        yellow: '#facc15',
        green: '#4ade80',
        blue: '#60a5fa',
        pink: '#f472b6',
        orange: '#fb923c',
        purple: '#a78bfa',
    })[value] ?? '#9ca3af';

const colorLabel = (value: string) => colorOptions.find((option) => option.value === value)?.label ?? value;

const { user } = useResourceAuth();
const canManage = (row: NoteRow): boolean =>
    Boolean(row && user.value?.id && row.user_id === user.value.id) || user.value?.role === 'super_admin';
const canCreate = computed(() => user.value?.role !== 'guest');

const term = ref(props.filters.q);
const color = ref(props.filters.highlight_color ?? '');

const formatDate = (value: string) => new Date(value).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });

const search = () =>
    router.get('/notes', { q: term.value, highlight_color: color.value }, { preserveState: true, replace: true });

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذه الملاحظة؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/notes/${id}`);
};
</script>
