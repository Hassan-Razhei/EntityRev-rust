<template>
    <AppLayout title="تعديل ملاحظة">
        <div class="mx-auto max-w-2xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل الملاحظة</h1>
                <Link :href="`/notes/${note.id}`" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="space-y-2">
                    <label for="content" class="text-sm font-medium text-gray-300">نص الملاحظة</label>
                    <textarea
                        id="content"
                        v-model="form.content"
                        rows="5"
                        required
                        autofocus
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.content" class="text-xs text-red-400">{{ form.errors.content }}</p>
                </div>

                <div class="space-y-2">
                    <label for="highlight_text" class="text-sm font-medium text-gray-300">النص المظلل</label>
                    <textarea
                        id="highlight_text"
                        v-model="form.highlight_text"
                        rows="2"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.highlight_text" class="text-xs text-red-400">{{ form.errors.highlight_text }}</p>
                </div>

                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="highlight_color" class="text-sm font-medium text-gray-300">لون التظليل</label>
                        <select
                            id="highlight_color"
                            v-model="form.highlight_color"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option v-for="option in colors" :key="option.value" :value="option.value">{{ option.label }}</option>
                        </select>
                        <p v-if="form.errors.highlight_color" class="text-xs text-red-400">{{ form.errors.highlight_color }}</p>
                    </div>

                    <label class="mt-8 flex items-center gap-3 text-sm text-gray-300">
                        <input v-model="form.is_private" type="checkbox" class="h-4 w-4 rounded border-white/20 bg-black/20" />
                        ملاحظة خاصة
                    </label>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/notes/${note.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث الملاحظة' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Note {
    id: string;
    content: string;
    highlight_text: string | null;
    highlight_color: string;
    is_private: boolean;
}

const props = defineProps<{
    note: Note;
    colors: { value: string; label: string }[];
}>();

const form = useForm({
    content: props.note.content,
    highlight_text: props.note.highlight_text ?? '',
    highlight_color: props.note.highlight_color,
    is_private: props.note.is_private,
});

const submit = () => form.patch(`/notes/${props.note.id}`);
</script>
