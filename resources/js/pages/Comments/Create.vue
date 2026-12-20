<template>
    <AppLayout title="إضافة تعليق">
        <div class="mx-auto max-w-2xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">إضافة تعليق جديد</h1>
                <Link href="/comments" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للقائمة
                </Link>
            </div>

            <form class="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="entity_type" class="text-sm font-medium text-gray-300">نوع الكيان</label>
                        <select
                            id="entity_type"
                            v-model="form.entity_type"
                            required
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option value="" disabled>اختر النوع...</option>
                            <option v-for="type in typeOptions" :key="type.value" :value="type.value">{{ type.label }}</option>
                        </select>
                        <p v-if="form.errors.entity_type" class="text-xs text-red-400">{{ form.errors.entity_type }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="entity_id" class="text-sm font-medium text-gray-300">الكيان</label>
                        <select
                            id="entity_id"
                            v-model="form.entity_id"
                            required
                            :disabled="!form.entity_type"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none disabled:opacity-50"
                        >
                            <option value="" disabled>اختر الكيان...</option>
                            <option v-for="entity in filteredEntities" :key="entity.id" :value="entity.id">
                                {{ entity.label }}
                            </option>
                        </select>
                        <p v-if="form.errors.entity_id" class="text-xs text-red-400">{{ form.errors.entity_id }}</p>
                    </div>
                </div>

                <div class="space-y-2">
                    <label for="parent_id" class="text-sm font-medium text-gray-300">التعليق الأب (اختياري)</label>
                    <select
                        id="parent_id"
                        v-model="form.parent_id"
                        :disabled="!form.entity_type || !form.entity_id"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none disabled:opacity-50"
                    >
                        <option value="">بدون تعليق أب</option>
                        <option v-for="option in replyTargets" :key="option.id" :value="option.id">
                            {{ option.label }}
                        </option>
                    </select>
                    <p v-if="form.errors.parent_id" class="text-xs text-red-400">{{ form.errors.parent_id }}</p>
                </div>

                <div class="space-y-2">
                    <label for="content" class="text-sm font-medium text-gray-300">نص التعليق</label>
                    <textarea
                        id="content"
                        v-model="form.content"
                        rows="6"
                        required
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        placeholder="اكتب التعليق..."
                    />
                    <p v-if="form.errors.content" class="text-xs text-red-400">{{ form.errors.content }}</p>
                </div>

                <div class="space-y-2">
                    <label for="anchor_id" class="text-sm font-medium text-gray-300">المعرّف الذري (اختياري)</label>
                    <input
                        id="anchor_id"
                        v-model="form.anchor_id"
                        type="text"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        placeholder="مثال: paragraph-12"
                    />
                    <p v-if="form.errors.anchor_id" class="text-xs text-red-400">{{ form.errors.anchor_id }}</p>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        href="/comments"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'حفظ التعليق' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';
import { computed, watch } from 'vue';

import AppLayout from '../../layouts/AppLayout.vue';

interface EntityOption {
    entity_type: string;
    entity_type_label: string;
    id: string;
    label: string;
}

interface CommentOption {
    id: string;
    entity_type: string;
    entity_id: string;
    label: string;
}

const props = defineProps<{ entities: EntityOption[]; comments: CommentOption[] }>();

const form = useForm({
    entity_type: '',
    entity_id: '',
    parent_id: '',
    content: '',
    anchor_id: '',
});

const typeOptions = computed(() => {
    const seen = new Map<string, string>();
    for (const entity of props.entities) {
        if (!seen.has(entity.entity_type)) seen.set(entity.entity_type, entity.entity_type_label);
    }
    return [...seen.entries()].map(([value, label]) => ({ value, label }));
});

const filteredEntities = computed(() => props.entities.filter((entity) => entity.entity_type === form.entity_type));

const replyTargets = computed(() =>
    props.comments.filter(
        (comment) => comment.entity_type === form.entity_type && comment.entity_id === form.entity_id,
    ),
);

watch(
    () => form.entity_type,
    () => {
        form.entity_id = '';
        form.parent_id = '';
    },
);

watch(
    () => form.entity_id,
    () => {
        form.parent_id = '';
    },
);

const submit = () =>
    form
        .transform((data) => ({
            ...data,
            parent_id: data.parent_id || null,
        }))
        .post('/comments');
</script>
