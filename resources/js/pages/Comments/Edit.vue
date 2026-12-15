<template>
    <AppLayout :title="`تعديل تعليق`">
        <div class="mx-auto max-w-2xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل التعليق</h1>
                <Link :href="`/comments/${comment.id}`" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="space-y-2">
                    <label for="content" class="text-sm font-medium text-gray-300">نص التعليق</label>
                    <textarea
                        id="content"
                        v-model="form.content"
                        rows="6"
                        required
                        autofocus
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.content" class="text-xs text-red-400">{{ form.errors.content }}</p>
                </div>

                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="status" class="text-sm font-medium text-gray-300">الحالة</label>
                        <select
                            id="status"
                            v-model="form.status"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option v-for="status in statuses" :key="status.value" :value="status.value">
                                {{ status.label }}
                            </option>
                        </select>
                        <p v-if="form.errors.status" class="text-xs text-red-400">{{ form.errors.status }}</p>
                    </div>

                    <label class="mt-8 flex items-center gap-3 text-sm text-gray-300">
                        <input v-model="form.is_internal" type="checkbox" class="h-4 w-4 rounded border-white/20 bg-black/20" />
                        تعليق داخلي (للفريق فقط)
                    </label>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/comments/${comment.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث التعليق' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Comment {
    id: string;
    content: string;
    status: string;
    is_internal: boolean;
}

const props = defineProps<{
    comment: Comment;
    statuses: { value: string; label: string }[];
}>();

const form = useForm({
    content: props.comment.content,
    status: props.comment.status,
    is_internal: props.comment.is_internal,
});

const submit = () => form.patch(`/comments/${props.comment.id}`);
</script>
