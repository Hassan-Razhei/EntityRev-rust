<template>
    <AppLayout :title="`تعديل: ${booker.name}`">
        <div class="mx-auto max-w-2xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل المساهم</h1>
                <Link :href="`/bookers/${booker.id}`" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="name" class="text-sm font-medium text-gray-300">الاسم</label>
                        <input
                            id="name"
                            v-model="form.name"
                            type="text"
                            required
                            autofocus
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.name" class="text-xs text-red-400">{{ form.errors.name }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="booker_type" class="text-sm font-medium text-gray-300">النوع</label>
                        <select
                            id="booker_type"
                            v-model="form.booker_type"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option v-for="type in types" :key="type.value" :value="type.value">{{ type.label }}</option>
                        </select>
                        <p v-if="form.errors.booker_type" class="text-xs text-red-400">{{ form.errors.booker_type }}</p>
                    </div>
                </div>

                <div class="space-y-2">
                    <label for="full_name" class="text-sm font-medium text-gray-300">الاسم الكامل</label>
                    <input
                        id="full_name"
                        v-model="form.full_name"
                        type="text"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.full_name" class="text-xs text-red-400">{{ form.errors.full_name }}</p>
                </div>

                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="canonical_urn" class="text-sm font-medium text-gray-300">المعرّف الموحّد (URN)</label>
                        <input
                            id="canonical_urn"
                            v-model="form.canonical_urn"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.canonical_urn" class="text-xs text-red-400">{{ form.errors.canonical_urn }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="death_hijri_year" class="text-sm font-medium text-gray-300">سنة الوفاة (هجري)</label>
                        <input
                            id="death_hijri_year"
                            v-model.number="form.death_hijri_year"
                            type="number"
                            min="1"
                            max="1500"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.death_hijri_year" class="text-xs text-red-400">
                            {{ form.errors.death_hijri_year }}
                        </p>
                    </div>
                </div>

                <div class="space-y-2">
                    <label for="country" class="text-sm font-medium text-gray-300">البلد</label>
                    <input
                        id="country"
                        v-model="form.country"
                        type="text"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.country" class="text-xs text-red-400">{{ form.errors.country }}</p>
                </div>

                <div class="space-y-2">
                    <label for="bio" class="text-sm font-medium text-gray-300">نبذة</label>
                    <textarea
                        id="bio"
                        v-model="form.bio"
                        rows="4"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.bio" class="text-xs text-red-400">{{ form.errors.bio }}</p>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/bookers/${booker.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث المساهم' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Booker {
    id: string;
    name: string;
    full_name: string | null;
    canonical_urn: string | null;
    booker_type: string;
    death_hijri_year: number | null;
    country: string | null;
    bio: string | null;
}

const props = defineProps<{
    booker: Booker;
    types: { value: string; label: string }[];
}>();

const form = useForm({
    name: props.booker.name,
    full_name: props.booker.full_name ?? '',
    canonical_urn: props.booker.canonical_urn ?? '',
    booker_type: props.booker.booker_type,
    death_hijri_year: props.booker.death_hijri_year ?? ('' as number | ''),
    country: props.booker.country ?? '',
    bio: props.booker.bio ?? '',
});

const submit = () => form.patch(`/bookers/${props.booker.id}`);
</script>
