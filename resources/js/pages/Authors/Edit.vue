<template>
    <AppLayout :title="`تعديل: ${author.full_name}`">
        <div class="mx-auto max-w-3xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل بيانات المؤلف</h1>
                <Link
                    :href="`/authors/${author.id}`"
                    class="text-xs font-bold text-gray-400 transition hover:text-white"
                >
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="full_name" class="text-sm font-medium text-gray-300">الاسم الكامل</label>
                        <input
                            id="full_name"
                            v-model="form.full_name"
                            type="text"
                            required
                            autofocus
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.full_name" class="text-xs text-red-400">{{ form.errors.full_name }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="famous_name" class="text-sm font-medium text-gray-300">الاسم المشهور</label>
                        <input
                            id="famous_name"
                            v-model="form.famous_name"
                            type="text"
                            required
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.famous_name" class="text-xs text-red-400">{{ form.errors.famous_name }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="kunya" class="text-sm font-medium text-gray-300">الكنية</label>
                        <input
                            id="kunya"
                            v-model="form.kunya"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.kunya" class="text-xs text-red-400">{{ form.errors.kunya }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="laqab" class="text-sm font-medium text-gray-300">اللقب</label>
                        <input
                            id="laqab"
                            v-model="form.laqab"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.laqab" class="text-xs text-red-400">{{ form.errors.laqab }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="nisba" class="text-sm font-medium text-gray-300">النسبة</label>
                        <input
                            id="nisba"
                            v-model="form.nisba"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.nisba" class="text-xs text-red-400">{{ form.errors.nisba }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="century_hijri" class="text-sm font-medium text-gray-300">القرن الهجري</label>
                        <input
                            id="century_hijri"
                            v-model="form.century_hijri"
                            type="number"
                            min="1"
                            max="15"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.century_hijri" class="text-xs text-red-400">
                            {{ form.errors.century_hijri }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="birth_hijri_year" class="text-sm font-medium text-gray-300"
                            >سنة الولادة (هجري)</label
                        >
                        <input
                            id="birth_hijri_year"
                            v-model="form.birth_hijri_year"
                            type="number"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.birth_hijri_year" class="text-xs text-red-400">
                            {{ form.errors.birth_hijri_year }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="death_hijri_year" class="text-sm font-medium text-gray-300"
                            >سنة الوفاة (هجري)</label
                        >
                        <input
                            id="death_hijri_year"
                            v-model="form.death_hijri_year"
                            type="number"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.death_hijri_year" class="text-xs text-red-400">
                            {{ form.errors.death_hijri_year }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="birth_gregorian_year" class="text-sm font-medium text-gray-300">
                            سنة الولادة (ميلادي)
                        </label>
                        <input
                            id="birth_gregorian_year"
                            v-model="form.birth_gregorian_year"
                            type="number"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.birth_gregorian_year" class="text-xs text-red-400">
                            {{ form.errors.birth_gregorian_year }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="death_gregorian_year" class="text-sm font-medium text-gray-300">
                            سنة الوفاة (ميلادي)
                        </label>
                        <input
                            id="death_gregorian_year"
                            v-model="form.death_gregorian_year"
                            type="number"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.death_gregorian_year" class="text-xs text-red-400">
                            {{ form.errors.death_gregorian_year }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="madhab" class="text-sm font-medium text-gray-300">المذهب الفقهي</label>
                        <input
                            id="madhab"
                            v-model="form.madhab"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.madhab" class="text-xs text-red-400">{{ form.errors.madhab }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="original_region" class="text-sm font-medium text-gray-300">الإقليم</label>
                        <input
                            id="original_region"
                            v-model="form.original_region"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.original_region" class="text-xs text-red-400">
                            {{ form.errors.original_region }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="viaf_id" class="text-sm font-medium text-gray-300">معرّف VIAF</label>
                        <input
                            id="viaf_id"
                            v-model="form.viaf_id"
                            type="text"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.viaf_id" class="text-xs text-red-400">{{ form.errors.viaf_id }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="wikidata_id" class="text-sm font-medium text-gray-300">معرّف Wikidata</label>
                        <input
                            id="wikidata_id"
                            v-model="form.wikidata_id"
                            type="text"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.wikidata_id" class="text-xs text-red-400">{{ form.errors.wikidata_id }}</p>
                    </div>
                </div>

                <div class="space-y-2">
                    <label for="bio" class="text-sm font-medium text-gray-300">الترجمة</label>
                    <textarea
                        id="bio"
                        v-model="form.bio"
                        rows="5"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.bio" class="text-xs text-red-400">{{ form.errors.bio }}</p>
                </div>

                <label class="flex items-center gap-3 text-sm text-gray-300">
                    <input
                        v-model="form.is_verified"
                        type="checkbox"
                        class="h-4 w-4 rounded border-white/20 bg-black/20 text-emerald-500 focus:ring-emerald-500/50"
                    />
                    الضبط الاستنادي موثّق
                </label>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/authors/${author.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث المؤلف' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Author {
    id: string;
    full_name: string;
    famous_name: string;
    kunya: string | null;
    laqab: string | null;
    nisba: string | null;
    century_hijri: number | null;
    birth_hijri_year: number | null;
    death_hijri_year: number | null;
    birth_gregorian_year: number | null;
    death_gregorian_year: number | null;
    madhab: string | null;
    original_region: string | null;
    bio: string | null;
    viaf_id: string | null;
    wikidata_id: string | null;
    is_verified: boolean;
}

const props = defineProps<{ author: Author }>();

const form = useForm({
    full_name: props.author.full_name,
    famous_name: props.author.famous_name,
    kunya: props.author.kunya ?? '',
    laqab: props.author.laqab ?? '',
    nisba: props.author.nisba ?? '',
    century_hijri: (props.author.century_hijri ?? '') as string | number,
    birth_hijri_year: (props.author.birth_hijri_year ?? '') as string | number,
    death_hijri_year: (props.author.death_hijri_year ?? '') as string | number,
    birth_gregorian_year: (props.author.birth_gregorian_year ?? '') as string | number,
    death_gregorian_year: (props.author.death_gregorian_year ?? '') as string | number,
    madhab: props.author.madhab ?? '',
    original_region: props.author.original_region ?? '',
    bio: props.author.bio ?? '',
    viaf_id: props.author.viaf_id ?? '',
    wikidata_id: props.author.wikidata_id ?? '',
    is_verified: props.author.is_verified,
});

const toNumber = (value: string | number) => (value === '' ? null : Number(value));

const submit = () =>
    form
        .transform((data) => ({
            ...data,
            century_hijri: toNumber(data.century_hijri),
            birth_hijri_year: toNumber(data.birth_hijri_year),
            death_hijri_year: toNumber(data.death_hijri_year),
            birth_gregorian_year: toNumber(data.birth_gregorian_year),
            death_gregorian_year: toNumber(data.death_gregorian_year),
        }))
        .patch(`/authors/${props.author.id}`);
</script>
