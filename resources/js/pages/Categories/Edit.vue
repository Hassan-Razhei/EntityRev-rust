<template>
    <AppLayout :title="`تعديل: ${category.name}`">
        <div class="mx-auto max-w-2xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل التصنيف</h1>
                <Link
                    :href="`/categories/${category.id}`"
                    class="text-xs font-bold text-gray-400 transition hover:text-white"
                >
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="space-y-2">
                    <label for="name" class="text-sm font-medium text-gray-300">اسم التصنيف</label>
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
                    <label for="parent_id" class="text-sm font-medium text-gray-300">التصنيف الأعلى</label>
                    <select
                        id="parent_id"
                        v-model="form.parent_id"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    >
                        <option value="">بدون تصنيف أعلى</option>
                        <option v-for="parent in parents" :key="parent.id" :value="parent.id">
                            {{ parent.name }}
                        </option>
                    </select>
                    <p v-if="form.errors.parent_id" class="text-xs text-red-400">{{ form.errors.parent_id }}</p>
                </div>

                <div class="space-y-2">
                    <label for="description" class="text-sm font-medium text-gray-300">الوصف</label>
                    <textarea
                        id="description"
                        v-model="form.description"
                        rows="4"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.description" class="text-xs text-red-400">{{ form.errors.description }}</p>
                </div>

                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="icon" class="text-sm font-medium text-gray-300">الأيقونة</label>
                        <input
                            id="icon"
                            v-model="form.icon"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.icon" class="text-xs text-red-400">{{ form.errors.icon }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="color" class="text-sm font-medium text-gray-300">اللون</label>
                        <input
                            id="color"
                            v-model="form.color"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.color" class="text-xs text-red-400">{{ form.errors.color }}</p>
                    </div>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/categories/${category.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث التصنيف' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Category {
    id: string;
    name: string;
    parent_id: string | null;
    description: string | null;
    icon: string | null;
    color: string | null;
}

interface ParentOption {
    id: string;
    name: string;
}

const props = defineProps<{ category: Category; parents: ParentOption[] }>();

const form = useForm({
    name: props.category.name,
    parent_id: props.category.parent_id ?? '',
    description: props.category.description ?? '',
    icon: props.category.icon ?? '',
    color: props.category.color ?? '',
});

const submit = () => form.patch(`/categories/${props.category.id}`);
</script>
