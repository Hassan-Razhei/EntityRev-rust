<template>
    <AppLayout :title="collection.name">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/collections" class="transition hover:text-white">المجموعات</Link>
                    <span>/</span>
                    <span class="text-emerald-400">{{ collection.name }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        :href="`/collections/${collection.id}/edit`"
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
                <div class="flex flex-wrap items-center gap-3">
                    <h1 class="text-3xl font-black text-white">{{ collection.name }}</h1>
                    <span
                        v-if="collection.is_public"
                        class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                    >
                        عامة
                    </span>
                    <span
                        v-else
                        class="rounded-full border border-white/10 px-3 py-1 text-xs font-bold text-gray-500"
                    >
                        خاصة
                    </span>
                </div>
                <p class="mt-1 text-sm text-gray-500">{{ collection.slug ?? 'بدون معرف نصي' }}</p>
                <p v-if="collection.description" class="mt-4 leading-relaxed text-gray-300">
                    {{ collection.description }}
                </p>
                <p v-else class="mt-4 text-sm text-gray-600">لا يوجد وصف لهذه المجموعة.</p>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف التسلسلي</dt>
                        <dd class="mt-1 font-black text-white">{{ collection.serial_number }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المالك</dt>
                        <dd class="mt-1 font-black text-white">{{ collection.user?.name ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">عدد العناصر</dt>
                        <dd class="mt-1 font-black text-white">{{ collection.items_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الظهور</dt>
                        <dd class="mt-1 font-black text-white">{{ collection.is_public ? 'عامة' : 'خاصة' }}</dd>
                    </div>
                </dl>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface Collection {
    id: string;
    serial_number: number;
    name: string;
    slug: string | null;
    description: string | null;
    is_public: boolean;
    items_count: number;
    user: { id: string; name: string } | null;
}

const props = defineProps<{ collection: Collection }>();

const destroy = () => {
    if (confirm(`هل تريد حذف المجموعة «${props.collection.name}»؟`)) {
        router.delete(`/collections/${props.collection.id}`);
    }
};
</script>
