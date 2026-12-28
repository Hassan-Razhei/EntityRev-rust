<template>
    <AppLayout :title="topic.name">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/topics" class="transition hover:text-white">الموضوعات</Link>
                    <span>/</span>
                    <span class="text-emerald-400">{{ topic.name }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        v-if="canCurate"
                        :href="`/topics/${topic.id}/edit`"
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
                        {{ topic.name.slice(0, 1) }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <h1 class="text-3xl font-black text-white">{{ topic.name }}</h1>
                        <p class="mt-1 text-sm text-gray-500">
                            {{ topic.slug }}
                            <template v-if="parent"> · تابع لـ {{ parent.name }}</template>
                        </p>
                        <p v-if="topic.description" class="mt-4 leading-relaxed text-gray-300">
                            {{ topic.description }}
                        </p>
                        <p v-else class="mt-4 text-sm text-gray-600">لا يوجد وصف لهذا الموضوع.</p>
                    </div>
                </div>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف التسلسلي</dt>
                        <dd class="mt-1 font-black text-white">{{ topic.serial_number }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الموضوع الأب</dt>
                        <dd class="mt-1 font-black text-white">{{ parent?.name ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">عدد الفروع</dt>
                        <dd class="mt-1 font-black text-white">{{ children.length }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الكتب المرتبطة</dt>
                        <dd class="mt-1 font-black text-emerald-400">{{ topic.books_count }}</dd>
                    </div>
                </dl>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-6" data-test="topic-books">
                <div class="mb-4 flex items-center justify-between gap-3">
                    <h2 class="text-lg font-black text-white">الكتب المرتبطة</h2>
                    <span
                        class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-black text-emerald-400"
                    >
                        {{ topic.books_count }}
                    </span>
                </div>
                <ul v-if="topic.books.length" class="divide-y divide-white/5">
                    <li v-for="book in topic.books" :key="book.id" class="flex items-center justify-between gap-4 py-3">
                        <Link :href="`/books/${book.id}`" class="font-bold text-gray-200 hover:text-emerald-400">
                            {{ book.title }}
                        </Link>
                        <span class="text-xs text-gray-600" aria-hidden="true">←</span>
                    </li>
                </ul>
                <p v-else class="text-sm text-gray-600">لا توجد كتب مرتبطة بهذا الموضوع.</p>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-4 text-lg font-black text-white">الموضوعات الفرعية</h2>
                <ul v-if="children.length" class="divide-y divide-white/5">
                    <li v-for="child in children" :key="child.id" class="flex items-center justify-between gap-4 py-3">
                        <Link :href="`/topics/${child.id}`" class="font-bold text-gray-200 hover:text-emerald-400">
                            {{ child.name }}
                        </Link>
                        <span class="text-xs text-gray-500">{{ child.slug }}</span>
                    </li>
                </ul>
                <p v-else class="text-sm text-gray-600">لا توجد موضوعات فرعية.</p>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';

import { confirmAction } from '../../composables/confirmDialog';
import { useResourceAuth } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface Topic {
    id: string;
    serial_number: number;
    name: string;
    slug: string;
    description: string | null;
    books_count: number;
    books: Array<{ id: string; title: string }>;
}

const props = defineProps<{
    topic: Topic;

    parent: { id: string; name: string } | null;
    children: { id: string; name: string; slug: string }[];
}>();

const { canCurate, canSoftDelete } = useResourceAuth();

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف الموضوع «${props.topic.name}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/topics/${props.topic.id}`);
};
</script>
