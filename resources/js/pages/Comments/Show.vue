<template>
    <AppLayout title="تفاصيل التعليق">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/comments" class="transition hover:text-white">التعليقات</Link>
                    <span>/</span>
                    <span class="text-emerald-400">تفاصيل التعليق</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        v-if="canManage"
                        :href="`/comments/${comment.id}/edit`"
                        class="rounded-xl border border-emerald-500/20 px-5 py-2.5 text-emerald-400 transition hover:border-emerald-500/50"
                    >
                        تعديل
                    </Link>
                    <button
                        v-if="canManage"
                        type="button"
                        class="rounded-xl border border-red-500/20 px-5 py-2.5 text-red-400 transition hover:border-red-500/50"
                        @click="destroy"
                    >
                        حذف
                    </button>
                </div>
            </div>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                        <span
                            class="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-sm font-black text-emerald-400"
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

                <p class="mt-6 text-lg leading-relaxed whitespace-pre-line text-gray-200">{{ comment.content }}</p>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-3">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الكيان</dt>
                        <dd class="mt-1 font-black text-white">{{ comment.entity?.title ?? 'كيان محذوف' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف الذري</dt>
                        <dd class="mt-1 font-black text-white">{{ comment.anchor_id ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">التعليق الأب</dt>
                        <dd class="mt-1 truncate font-black text-white">{{ comment.parent?.content ?? '—' }}</dd>
                    </div>
                </dl>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <div class="mb-4 flex items-center justify-between">
                    <h2 class="text-lg font-black text-white">الردود</h2>
                    <span class="rounded-full border border-white/10 px-3 py-1 text-xs font-bold text-gray-400">
                        {{ comment.replies.length }}
                    </span>
                </div>

                <div v-if="comment.replies.length" class="space-y-3">
                    <article
                        v-for="reply in comment.replies"
                        :key="reply.id"
                        class="rounded-xl border border-white/10 bg-black/20 px-5 py-4"
                    >
                        <p class="text-sm leading-relaxed text-gray-300">{{ reply.content }}</p>
                        <p class="mt-2 text-xs text-gray-500">{{ formatDate(reply.created_at) }}</p>
                    </article>
                </div>
                <p v-else class="text-sm text-gray-500">لا توجد ردود على هذا التعليق.</p>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { computed } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import { useResourceAuth } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface CommentRow {
    id: string;
    content: string;
    status: string;
    is_internal: boolean;
    user_id?: string;
    anchor_id: string | null;
    created_at: string;
}

interface Comment extends CommentRow {
    user: { name: string } | null;
    entity: { title: string } | null;
    parent: CommentRow | null;
    replies: CommentRow[];
}

const props = defineProps<{ comment: Comment }>();

const { user } = useResourceAuth();
const canManage = computed(
    () =>
        Boolean(user.value?.id && props.comment.user_id && user.value.id === props.comment.user_id) ||
        user.value?.role === 'super_admin',
);

const labels: Record<string, string> = {
    pending: 'قيد المراجعة',
    approved: 'معتمد',
    rejected: 'مرفوض',
    flagged: 'مبلّغ عنه',
};

const statusLabel = (value: string) => labels[value] ?? value;

const formatDate = (value: string) => new Date(value).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذا التعليق؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/comments/${props.comment.id}`);
};
</script>
