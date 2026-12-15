<template>
    <AppLayout :title="`تعديل: ${language.name_arabic}`">
        <div class="mx-auto max-w-2xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل اللغة</h1>
                <Link :href="`/languages/${language.id}`" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="code" class="text-sm font-medium text-gray-300">رمز اللغة</label>
                        <input
                            id="code"
                            v-model="form.code"
                            type="text"
                            required
                            maxlength="10"
                            autofocus
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white uppercase focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.code" class="text-xs text-red-400">{{ form.errors.code }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="direction" class="text-sm font-medium text-gray-300">اتجاه الكتابة</label>
                        <select
                            id="direction"
                            v-model="form.direction"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option v-for="option in directions" :key="option.value" :value="option.value">
                                {{ option.label }}
                            </option>
                        </select>
                        <p v-if="form.errors.direction" class="text-xs text-red-400">{{ form.errors.direction }}</p>
                    </div>
                </div>

                <div class="space-y-2">
                    <label for="name_arabic" class="text-sm font-medium text-gray-300">الاسم بالعربية</label>
                    <input
                        id="name_arabic"
                        v-model="form.name_arabic"
                        type="text"
                        required
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.name_arabic" class="text-xs text-red-400">{{ form.errors.name_arabic }}</p>
                </div>

                <div class="space-y-2">
                    <label for="name_native" class="text-sm font-medium text-gray-300">الاسم الأصلي</label>
                    <input
                        id="name_native"
                        v-model="form.name_native"
                        type="text"
                        required
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.name_native" class="text-xs text-red-400">{{ form.errors.name_native }}</p>
                </div>

                <label class="flex items-center gap-3 text-sm text-gray-300">
                    <input v-model="form.is_active" type="checkbox" class="h-4 w-4 rounded border-white/20 bg-black/20" />
                    اللغة مفعّلة ومتاحة للاختيار
                </label>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/languages/${language.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث اللغة' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Language {
    id: string;
    code: string;
    name_arabic: string;
    name_native: string;
    direction: 'rtl' | 'ltr';
    is_active: boolean;
}

const props = defineProps<{
    language: Language;
    directions: { value: 'rtl' | 'ltr'; label: string }[];
}>();

const form = useForm({
    code: props.language.code,
    name_arabic: props.language.name_arabic,
    name_native: props.language.name_native,
    direction: props.language.direction,
    is_active: props.language.is_active,
});

const submit = () => form.patch(`/languages/${props.language.id}`);
</script>
