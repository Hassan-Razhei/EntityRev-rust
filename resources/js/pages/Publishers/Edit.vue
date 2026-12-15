<template>
    <AppLayout :title="`تعديل: ${publisher.name}`">
        <div class="mx-auto max-w-3xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل بيانات دار النشر</h1>
                <Link
                    :href="`/publishers/${publisher.id}`"
                    class="text-xs font-bold text-gray-400 transition hover:text-white"
                >
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2 sm:col-span-2">
                        <label for="name" class="text-sm font-medium text-gray-300">اسم دار النشر</label>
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
                        <label for="country_code" class="text-sm font-medium text-gray-300">رمز الدولة (ISO)</label>
                        <input
                            id="country_code"
                            v-model="form.country_code"
                            type="text"
                            maxlength="3"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.country_code" class="text-xs text-red-400">
                            {{ form.errors.country_code }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="city" class="text-sm font-medium text-gray-300">المدينة</label>
                        <input
                            id="city"
                            v-model="form.city"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.city" class="text-xs text-red-400">{{ form.errors.city }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="website_url" class="text-sm font-medium text-gray-300">الموقع الإلكتروني</label>
                        <input
                            id="website_url"
                            v-model="form.website_url"
                            type="url"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.website_url" class="text-xs text-red-400">
                            {{ form.errors.website_url }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="establishment_year" class="text-sm font-medium text-gray-300">سنة التأسيس</label>
                        <input
                            id="establishment_year"
                            v-model="form.establishment_year"
                            type="number"
                            min="1"
                            max="2100"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.establishment_year" class="text-xs text-red-400">
                            {{ form.errors.establishment_year }}
                        </p>
                    </div>

                    <div class="space-y-2 sm:col-span-2">
                        <label for="logo_path" class="text-sm font-medium text-gray-300">مسار الشعار</label>
                        <input
                            id="logo_path"
                            v-model="form.logo_path"
                            type="text"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.logo_path" class="text-xs text-red-400">{{ form.errors.logo_path }}</p>
                    </div>
                </div>

                <label class="flex items-center gap-3 text-sm text-gray-300">
                    <input
                        v-model="form.is_academic"
                        type="checkbox"
                        class="h-4 w-4 rounded border-white/20 bg-black/20 text-emerald-500 focus:ring-emerald-500/50"
                    />
                    دار نشر أكاديمية
                </label>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/publishers/${publisher.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث دار النشر' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Publisher {
    id: string;
    name: string;
    country_code: string | null;
    city: string | null;
    website_url: string | null;
    establishment_year: number | null;
    logo_path: string | null;
    is_academic: boolean;
}

const props = defineProps<{ publisher: Publisher }>();

const form = useForm({
    name: props.publisher.name,
    country_code: props.publisher.country_code ?? '',
    city: props.publisher.city ?? '',
    website_url: props.publisher.website_url ?? '',
    establishment_year: (props.publisher.establishment_year ?? '') as string | number,
    logo_path: props.publisher.logo_path ?? '',
    is_academic: props.publisher.is_academic,
});

const toNumber = (value: string | number) => (value === '' ? null : Number(value));

const submit = () =>
    form
        .transform((data) => ({
            ...data,
            establishment_year: toNumber(data.establishment_year),
        }))
        .patch(`/publishers/${props.publisher.id}`);
</script>
