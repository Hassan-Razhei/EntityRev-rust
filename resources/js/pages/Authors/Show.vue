<template>
    <AppLayout :title="author.full_name">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/authors" class="transition hover:text-white">المؤلفون</Link>
                    <span>/</span>
                    <span class="text-emerald-400">{{ author.full_name }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        v-if="canCurate"
                        :href="`/authors/${author.id}/edit`"
                        class="rounded-xl border border-emerald-500/20 px-5 py-2.5 text-emerald-400 transition hover:border-emerald-500/50"
                    >
                        تعديل
                    </Link>
                    <button
                        v-if="canSoftDelete"
                        type="button"
                        class="rounded-xl border border-red-500/20 px-5 py-2.5 text-red-400 transition hover:border-red-500/50"
                        @click="destroy"
                    >
                        حذف
                    </button>
                </div>
            </div>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <div class="flex items-start gap-5">
                    <span
                        class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-2xl font-black text-emerald-400"
                    >
                        {{ author.full_name.slice(0, 1) }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-3">
                            <h1 class="text-3xl font-black text-white">{{ author.full_name }}</h1>
                            <span
                                v-if="author.is_verified"
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                            >
                                موثّق
                            </span>
                        </div>
                        <p class="mt-1 text-sm text-gray-500">{{ author.famous_name }} · {{ author.slug }}</p>
                        <div class="mt-3 flex flex-wrap gap-2 text-xs font-bold text-gray-400">
                            <span v-if="author.kunya" class="rounded-full border border-white/10 px-3 py-1">
                                كنية: {{ author.kunya }}
                            </span>
                            <span v-if="author.laqab" class="rounded-full border border-white/10 px-3 py-1">
                                لقب: {{ author.laqab }}
                            </span>
                            <span v-if="author.nisba" class="rounded-full border border-white/10 px-3 py-1">
                                نسبة: {{ author.nisba }}
                            </span>
                        </div>
                        <p v-if="author.bio" class="mt-4 leading-relaxed text-gray-300">{{ author.bio }}</p>
                        <p v-else class="mt-4 text-sm text-gray-600">لا توجد ترجمة لهذا المؤلف.</p>
                    </div>
                </div>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف التسلسلي</dt>
                        <dd class="mt-1 font-black text-white">{{ author.serial_number }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">القرن الهجري</dt>
                        <dd class="mt-1 font-black text-white">{{ author.century_hijri ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المذهب</dt>
                        <dd class="mt-1 font-black text-white">{{ author.madhab ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الإقليم</dt>
                        <dd class="mt-1 font-black text-white">{{ author.original_region ?? '—' }}</dd>
                    </div>
                </dl>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-4 text-lg font-black text-white">الإنتاج العلمي</h2>
                <dl class="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4 text-center">
                        <dt class="text-xs text-gray-500">كتب</dt>
                        <dd class="mt-1 text-2xl font-black text-emerald-400">{{ author.books_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4 text-center">
                        <dt class="text-xs text-gray-500">مخطوطات</dt>
                        <dd class="mt-1 text-2xl font-black text-emerald-400">{{ author.manuscripts_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4 text-center">
                        <dt class="text-xs text-gray-500">صوتيات</dt>
                        <dd class="mt-1 text-2xl font-black text-emerald-400">{{ author.audios_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4 text-center">
                        <dt class="text-xs text-gray-500">مرئيات</dt>
                        <dd class="mt-1 text-2xl font-black text-emerald-400">{{ author.videos_count }}</dd>
                    </div>
                </dl>
            </section>

            <section class="grid gap-6 sm:grid-cols-2">
                <div class="rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-4 text-lg font-black text-white">التواريخ</h2>
                    <dl class="space-y-3 text-sm">
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الولادة (هجري)</dt>
                            <dd class="font-bold text-white">{{ author.birth_hijri_year ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الوفاة (هجري)</dt>
                            <dd class="font-bold text-white">{{ author.death_hijri_year ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الولادة (ميلادي)</dt>
                            <dd class="font-bold text-white">{{ author.birth_gregorian_year ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الوفاة (ميلادي)</dt>
                            <dd class="font-bold text-white">{{ author.death_gregorian_year ?? '—' }}</dd>
                        </div>
                    </dl>
                </div>

                <div class="rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-4 text-lg font-black text-white">المعرّفات الاستنادية</h2>
                    <dl class="space-y-3 text-sm">
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">VIAF</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ author.viaf_id ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">Wikidata</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ author.wikidata_id ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الضبط الاستنادي</dt>
                            <dd class="font-bold" :class="author.is_verified ? 'text-emerald-400' : 'text-gray-500'">
                                {{ author.is_verified ? 'موثّق' : 'غير موثّق' }}
                            </dd>
                        </div>
                    </dl>
                </div>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';

import { confirmAction } from '../../composables/confirmDialog';
import { useResourceAuth } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface Author {
    id: string;
    serial_number: number;
    full_name: string;
    famous_name: string;
    kunya: string | null;
    laqab: string | null;
    nisba: string | null;
    slug: string;
    birth_hijri_year: number | null;
    death_hijri_year: number | null;
    birth_gregorian_year: number | null;
    death_gregorian_year: number | null;
    century_hijri: number | null;
    madhab: string | null;
    original_region: string | null;
    bio: string | null;
    viaf_id: string | null;
    wikidata_id: string | null;
    is_verified: boolean;
    books_count: number;
    manuscripts_count: number;
    audios_count: number;
    videos_count: number;
}

const props = defineProps<{ author: Author }>();

const { canCurate, canSoftDelete } = useResourceAuth();

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف المؤلف «${props.author.full_name}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/authors/${props.author.id}`);
};
</script>
