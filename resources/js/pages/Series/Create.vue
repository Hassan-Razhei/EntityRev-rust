<template>
    <AppLayout title="إضافة سلسلة">
        <div class="mx-auto max-w-3xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">إضافة سلسلة جديدة</h1>
                <Link href="/series" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للقائمة
                </Link>
            </div>

            <form class="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2 sm:col-span-2">
                        <label for="title" class="text-sm font-medium text-gray-300">عنوان السلسلة</label>
                        <input
                            id="title"
                            v-model="form.title"
                            type="text"
                            required
                            autofocus
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                            placeholder="مثال: سلسلة التراث"
                        />
                        <p v-if="form.errors.title" class="text-xs text-red-400">{{ form.errors.title }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="author_id" class="text-sm font-medium text-gray-300">العالم المسؤول</label>
                        <select
                            id="author_id"
                            v-model="form.author_id"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option value="">بدون عالم محدد</option>
                            <option v-for="author in authors" :key="author.id" :value="author.id">
                                {{ author.label }}
                            </option>
                        </select>
                        <p v-if="form.errors.author_id" class="text-xs text-red-400">{{ form.errors.author_id }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="parent_id" class="text-sm font-medium text-gray-300">السلسلة الأب</label>
                        <select
                            id="parent_id"
                            v-model="form.parent_id"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option value="">بدون سلسلة أب (جذر)</option>
                            <option v-for="parent in parents" :key="parent.id" :value="parent.id">
                                {{ parent.label }}
                            </option>
                        </select>
                        <p v-if="form.errors.parent_id" class="text-xs text-red-400">{{ form.errors.parent_id }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="kind" class="text-sm font-medium text-gray-300">نوع السلسلة</label>
                        <input
                            id="kind"
                            v-model="form.kind"
                            type="text"
                            maxlength="50"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                            placeholder="مثال: برنامج"
                        />
                        <p v-if="form.errors.kind" class="text-xs text-red-400">{{ form.errors.kind }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="order_column" class="text-sm font-medium text-gray-300">ترتيب العرض</label>
                        <input
                            id="order_column"
                            v-model="form.order_column"
                            type="number"
                            min="0"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.order_column" class="text-xs text-red-400">
                            {{ form.errors.order_column }}
                        </p>
                    </div>

                    <div class="space-y-2 sm:col-span-2">
                        <label for="description" class="text-sm font-medium text-gray-300">الوصف</label>
                        <textarea
                            id="description"
                            v-model="form.description"
                            rows="5"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.description" class="text-xs text-red-400">
                            {{ form.errors.description }}
                        </p>
                    </div>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        href="/series"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'حفظ السلسلة' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

defineProps<{
    authors: { id: string; label: string }[];
    parents: { id: string; label: string }[];
}>();

const form = useForm({
    title: '',
    author_id: '',
    parent_id: '',
    kind: '',
    order_column: 0 as string | number,
    description: '',
});

const submit = () =>
    form
        .transform((data) => ({
            ...data,
            author_id: data.author_id || null,
            parent_id: data.parent_id || null,
            kind: data.kind || null,
            order_column: Number(data.order_column || 0),
        }))
        .post('/series');
</script>
