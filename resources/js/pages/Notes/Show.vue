<template>
    <AppLayout title="تفاصيل الملاحظة">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/notes" class="transition hover:text-white">الملاحظات</Link>
                    <span>/</span>
                    <span class="text-emerald-400">تفاصيل الملاحظة</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        v-if="canManage"
                        :href="`/notes/${note.id}/edit`"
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

                <p class="mt-6 text-lg leading-relaxed whitespace-pre-line text-gray-200">{{ note.content }}</p>

                <blockquote
                    v-if="note.highlight_text"
                    class="mt-6 border-r-4 border-emerald-500/40 bg-black/20 px-5 py-3 text-gray-400"
                >
                    {{ note.highlight_text }}
                </blockquote>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-3">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الكيان</dt>
                        <dd class="mt-1 font-black text-white">{{ note.entity?.title ?? 'كيان محذوف' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">عقدة المحتوى</dt>
                        <dd class="mt-1 font-black text-white">{{ note.node?.title ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف الذري</dt>
                        <dd class="mt-1 font-black text-white">{{ note.anchor_id ?? '—' }}</dd>
                    </div>
                </dl>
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

interface Note {
    id: string;
    content: string;
    highlight_text: string | null;
    highlight_color: string;
    is_private: boolean;
    user_id?: string;
    anchor_id: string | null;
    created_at: string;
    user: { name: string } | null;
    entity: { title: string } | null;
    node: { title: string } | null;
}

const props = defineProps<{ note: Note }>();

const { user } = useResourceAuth();
const canManage = computed(
    () =>
        Boolean(user.value?.id && props.note.user_id && user.value.id === props.note.user_id) ||
        user.value?.role === 'super_admin',
);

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

const formatDate = (value: string) => new Date(value).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذه الملاحظة؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/notes/${props.note.id}`);
};
</script>
