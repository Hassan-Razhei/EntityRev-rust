<template>
    <AppLayout :title="publisher.name">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/publishers" class="transition hover:text-white">دور النشر</Link>
                    <span>/</span>
                    <span class="text-emerald-400">{{ publisher.name }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        v-if="canCurate"
                        :href="`/publishers/${publisher.id}/edit`"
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
                        {{ publisher.name.slice(0, 1) }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-3">
                            <h1 class="text-3xl font-black text-white">{{ publisher.name }}</h1>
                            <span
                                v-if="publisher.is_academic"
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                            >
                                أكاديمية
                            </span>
                        </div>
                        <p class="mt-1 text-sm text-gray-500">{{ publisher.slug }}</p>
                        <a
                            v-if="publisher.website_url"
                            :href="publisher.website_url"
                            target="_blank"
                            rel="noopener"
                            dir="ltr"
                            class="mt-3 inline-block text-sm font-bold text-emerald-400 hover:underline"
                        >
                            {{ publisher.website_url }}
                        </a>
                    </div>
                </div>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف التسلسلي</dt>
                        <dd class="mt-1 font-black text-white">{{ publisher.serial_number }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">رمز الدولة</dt>
                        <dd class="mt-1 font-black text-white" dir="ltr">{{ publisher.country_code ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المدينة</dt>
                        <dd class="mt-1 font-black text-white">{{ publisher.city ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">سنة التأسيس</dt>
                        <dd class="mt-1 font-black text-white">{{ publisher.establishment_year ?? '—' }}</dd>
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

interface Publisher {
    id: string;
    serial_number: number;
    name: string;
    slug: string;
    country_code: string | null;
    city: string | null;
    website_url: string | null;
    establishment_year: number | null;
    logo_path: string | null;
    is_academic: boolean;
}

const props = defineProps<{ publisher: Publisher }>();

const { canCurate, canSoftDelete } = useResourceAuth();

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف دار النشر «${props.publisher.name}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/publishers/${props.publisher.id}`);
};
</script>
