<template>
    <AppLayout :title="booker.name">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/bookers" class="transition hover:text-white">المساهمون</Link>
                    <span>/</span>
                    <span class="text-emerald-400">{{ booker.name }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        v-if="canCurate"
                        :href="`/bookers/${booker.id}/edit`"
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
                        {{ booker.name.slice(0, 1) }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <h1 class="text-3xl font-black text-white">{{ booker.name }}</h1>
                        <p v-if="booker.full_name" class="mt-1 text-sm text-gray-500">{{ booker.full_name }}</p>
                        <div class="mt-3 flex flex-wrap gap-2">
                            <span
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                            >
                                {{ typeLabel(booker.booker_type) }}
                            </span>
                            <span
                                v-if="booker.country"
                                class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-bold text-gray-300"
                            >
                                {{ booker.country }}
                            </span>
                            <span
                                v-if="booker.death_hijri_year"
                                class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-bold text-gray-300"
                            >
                                توفي {{ booker.death_hijri_year }} هـ
                            </span>
                        </div>
                    </div>
                </div>

                <p v-if="booker.bio" class="mt-6 leading-relaxed text-gray-300">{{ booker.bio }}</p>
                <p v-else class="mt-6 text-sm text-gray-600">لا توجد نبذة لهذا المساهم.</p>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-3">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف التسلسلي</dt>
                        <dd class="mt-1 font-black text-white">{{ booker.serial_number }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف النصي</dt>
                        <dd class="mt-1 font-black text-white">{{ booker.slug }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف الموحّد</dt>
                        <dd class="mt-1 truncate font-black text-white" :title="booker.canonical_urn ?? undefined">
                            {{ booker.canonical_urn ?? '—' }}
                        </dd>
                    </div>
                </dl>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <h2 class="mb-4 text-lg font-black text-white">المساهمات في الأرشيف</h2>
                <dl class="grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الكتب</dt>
                        <dd class="mt-1 text-2xl font-black text-white">{{ booker.books_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المخطوطات</dt>
                        <dd class="mt-1 text-2xl font-black text-white">{{ booker.manuscripts_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الصوتيات</dt>
                        <dd class="mt-1 text-2xl font-black text-white">{{ booker.audios_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المرئيات</dt>
                        <dd class="mt-1 text-2xl font-black text-white">{{ booker.videos_count }}</dd>
                    </div>
                </dl>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';

import { confirmAction } from '../../composables/confirmDialog';
import { useResourceAuth } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface Booker {
    id: string;
    name: string;
    full_name: string | null;
    slug: string;
    canonical_urn: string | null;
    booker_type: string;
    death_hijri_year: number | null;
    country: string | null;
    bio: string | null;
    serial_number: number;
    books_count: number;
    manuscripts_count: number;
    audios_count: number;
    videos_count: number;
}

const props = defineProps<{ booker: Booker }>();

const { canCurate, canSoftDelete } = useResourceAuth();

const labels: Record<string, string> = {
    person: 'شخص',
    organization: 'مؤسسة',
    committee: 'لجنة',
    academy: 'مجمع علمي',
};

const typeLabel = (value: string) => labels[value] ?? value;

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف المساهم «${props.booker.name}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/bookers/${props.booker.id}`);
};
</script>
