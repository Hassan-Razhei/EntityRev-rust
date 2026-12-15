<template>
    <AppLayout :title="`تعديل: ${tag.name}`">
        <div class="mx-auto max-w-2xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل الوسم</h1>
                <Link :href="`/tags/${tag.id}`" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="space-y-2">
                    <label for="name" class="text-sm font-medium text-gray-300">اسم الوسم</label>
                    <input
                        id="name"
                        v-model="form.name"
                        type="text"
                        required
                        autofocus
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.name" class="text-xs text-red-400">{{ form.errors.name }}</p>
                </div>

                <div class="space-y-2">
                    <label for="tag_type" class="text-sm font-medium text-gray-300">نوع الوسم</label>
                    <input
                        id="tag_type"
                        v-model="form.tag_type"
                        type="text"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.tag_type" class="text-xs text-red-400">{{ form.errors.tag_type }}</p>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/tags/${tag.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث الوسم' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Tag {
    id: string;
    name: string;
    tag_type: string;
}

const props = defineProps<{ tag: Tag }>();

const form = useForm({ name: props.tag.name, tag_type: props.tag.tag_type });

const submit = () => form.patch(`/tags/${props.tag.id}`);
</script>
