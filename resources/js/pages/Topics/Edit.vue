<template>
    <AppLayout :title="`تعديل: ${topic.name}`">
        <div class="mx-auto max-w-3xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل الموضوع</h1>
                <Link
                    :href="`/topics/${topic.id}`"
                    class="text-xs font-bold text-gray-400 transition hover:text-white"
                >
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="space-y-2">
                    <label for="name" class="text-sm font-medium text-gray-300">اسم الموضوع</label>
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
                    <label for="parent_id" class="text-sm font-medium text-gray-300">الموضوع الأب</label>
                    <select
                        id="parent_id"
                        v-model="form.parent_id"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    >
                        <option value="">بدون موضوع أب (جذر)</option>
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
                        rows="5"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.description" class="text-xs text-red-400">{{ form.errors.description }}</p>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/topics/${topic.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث الموضوع' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Topic {
    id: string;
    name: string;
    parent_id: string | null;
    description: string | null;
}

const props = defineProps<{
    topic: Topic;
    parents: { id: string; name: string }[];
}>();

const form = useForm({
    name: props.topic.name,
    parent_id: props.topic.parent_id ?? '',
    description: props.topic.description ?? '',
});

const submit = () =>
    form.transform((data) => ({ ...data, parent_id: data.parent_id || null })).patch(`/topics/${props.topic.id}`);
</script>
