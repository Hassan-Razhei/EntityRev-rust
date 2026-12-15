<template>
    <AppLayout :title="series.title">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/series" class="transition hover:text-white">السلاسل</Link>
                    <span>/</span>
                    <span class="text-emerald-400">{{ series.title }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        :href="`/series/${series.id}/edit`"
                        class="rounded-xl border border-emerald-500/20 px-5 py-2.5 text-emerald-400 transition hover:border-emerald-500/50"
                    >
                        تعديل
                    </Link>
                    <button
                        type="button"
                        class="rounded-xl border border-red-500/20 px-5 py-2.5 text-red-400 transition hover:border-red-500/50"
                        @click="destroy"
                    >
                        حذف
                    </button>
                </div>
            </div>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <h1 class="text-3xl font-black text-white">{{ series.title }}</h1>
                <p class="mt-1 text-sm text-gray-500">{{ series.slug ?? 'بدون معرف نصي' }}</p>
                <p v-if="series.description" class="mt-4 leading-relaxed text-gray-300">
                    {{ series.description }}
                </p>
                <p v-else class="mt-4 text-sm text-gray-600">لا يوجد وصف لهذه السلسلة.</p>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف التسلسلي</dt>
                        <dd class="mt-1 font-black text-white">{{ series.serial_number }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">العالم المسؤول</dt>
                        <dd class="mt-1 font-black text-white">{{ series.author?.full_name ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الترتيب</dt>
                        <dd class="mt-1 font-black text-white">{{ series.order_column }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">عدد العناصر</dt>
                        <dd class="mt-1 font-black text-white">{{ series.items_count }}</dd>
                    </div>
                </dl>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Series {
    id: string;
    serial_number: number;
    title: string;
    slug: string | null;
    description: string | null;
    order_column: number;
    items_count: number;
    author: { id: string; full_name: string } | null;
}

const props = defineProps<{ series: Series }>();

const destroy = () => {
    if (confirm(`هل تريد حذف السلسلة «${props.series.title}»؟`)) {
        router.delete(`/series/${props.series.id}`);
    }
};
</script>
