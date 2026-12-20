<template>
    <AppLayout title="التعليقات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-emerald-400">التعليقات</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
                    ملاحظات القراء والمراجعين على الكيانات
                </p>
            </div>
            <Link
                href="/comments/create"
                class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
            >
                + إضافة تعليق جديد
            </Link>
        </div>

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في نص التعليق..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <select
                v-model="status"
                class="w-56 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            >
                <option value="">كل الحالات</option>
                <option value="pending">قيد المراجعة</option>
                <option value="approved">معتمد</option>
                <option value="rejected">مرفوض</option>
                <option value="flagged">مبلّغ عنه</option>
            </select>
        </form>

        <div class="space-y-3">
            <article
                v-for="comment in comments.data"
                :key="comment.id"
                class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-emerald-500/20"
            >
                <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="flex items-center gap-3">
                        <span
                            class="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/10 text-xs font-black text-emerald-400"
                        >
                            {{ comment.user?.name?.slice(0, 1) ?? '؟' }}
                        </span>
                        <div>
                            <p class="text-sm font-black text-white">{{ comment.user?.name ?? 'مستخدم محذوف' }}</p>
                            <p class="text-xs text-gray-500">{{ formatDate(comment.created_at) }}</p>
                        </div>
                    </div>

                    <div class="flex items-center gap-2 text-xs font-bold">
                        <span
                            class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-emerald-400"
                        >
                            {{ statusLabel(comment.status) }}
                        </span>
                        <span
                            v-if="comment.is_internal"
                            class="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-amber-400"
                        >
                            داخلي
                        </span>
                    </div>
                </div>

                <p class="mt-4 line-clamp-3 text-sm leading-relaxed text-gray-300">{{ comment.content }}</p>

                <div
                    class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4 text-xs"
                >
                    <span class="text-gray-500">
                        على: <span class="font-bold text-gray-300">{{ comment.entity?.title ?? 'كيان محذوف' }}</span>
                    </span>
                    <div class="flex items-center gap-2 font-bold">
                        <Link
                            :href="`/comments/${comment.id}`"
                            class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                        >
                            عرض
                        </Link>
                        <Link
                            :href="`/comments/${comment.id}/edit`"
                            class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                        >
                            تعديل
                        </Link>
                        <button
                            type="button"
                            class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                            @click="destroy(comment.id)"
                        >
                            حذف
                        </button>
                    </div>
                </div>
            </article>

            <p
                v-if="comments.data.length === 0"
                class="rounded-2xl border border-white/10 bg-white/5 px-5 py-12 text-center text-gray-500"
            >
                لا توجد تعليقات مطابقة.
            </p>
        </div>

        <nav class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <template v-for="(link, index) in comments.links" :key="index">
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

interface CommentRow {
    id: string;
    content: string;
    status: string;
    is_internal: boolean;
    created_at: string;
    user: { name: string } | null;
    entity: { title: string } | null;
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
    comments: Paginator<CommentRow>;
    filters: { q: string; status: string | null };
}>();

const term = ref(props.filters.q);
const status = ref(props.filters.status ?? '');

const labels: Record<string, string> = {
    pending: 'قيد المراجعة',
    approved: 'معتمد',
    rejected: 'مرفوض',
    flagged: 'مبلّغ عنه',
};

const statusLabel = (value: string) => labels[value] ?? value;

const formatDate = (value: string) => new Date(value).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });

const search = () =>
    router.get('/comments', { q: term.value, status: status.value }, { preserveState: true, replace: true });

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذا التعليق؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/comments/${id}`);
};
</script>
