<template>
    <AppLayout :title="`تعديل: ${shelf.name}`">
        <div class="mx-auto max-w-2xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل الرف</h1>
                <Link :href="`/shelves/${shelf.id}`" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="space-y-2">
                    <label for="name" class="text-sm font-medium text-gray-300">اسم الرف</label>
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

                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="library_name" class="text-sm font-medium text-gray-300">المكتبة</label>
                        <input
                            id="library_name"
                            v-model="form.library_name"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.library_name" class="text-xs text-red-400">{{ form.errors.library_name }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="hall_name" class="text-sm font-medium text-gray-300">القاعة</label>
                        <input
                            id="hall_name"
                            v-model="form.hall_name"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.hall_name" class="text-xs text-red-400">{{ form.errors.hall_name }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="cabinet_number" class="text-sm font-medium text-gray-300">رقم الخزانة</label>
                        <input
                            id="cabinet_number"
                            v-model="form.cabinet_number"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.cabinet_number" class="text-xs text-red-400">{{ form.errors.cabinet_number }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="shelf_number" class="text-sm font-medium text-gray-300">رقم الرف</label>
                        <input
                            id="shelf_number"
                            v-model="form.shelf_number"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.shelf_number" class="text-xs text-red-400">{{ form.errors.shelf_number }}</p>
                    </div>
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

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/shelves/${shelf.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث الرف' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Shelf {
    id: string;
    name: string;
    library_name: string | null;
    hall_name: string | null;
    cabinet_number: string | null;
    shelf_number: string | null;
    description: string | null;
}

const props = defineProps<{ shelf: Shelf }>();

const form = useForm({
    name: props.shelf.name,
    library_name: props.shelf.library_name ?? '',
    hall_name: props.shelf.hall_name ?? '',
    cabinet_number: props.shelf.cabinet_number ?? '',
    shelf_number: props.shelf.shelf_number ?? '',
    description: props.shelf.description ?? '',
});

const submit = () => form.patch(`/shelves/${props.shelf.id}`);
</script>
