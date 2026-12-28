<template>
    <AppLayout :title="book.title">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/books" class="transition hover:text-white">الكتب</Link>
                    <span>/</span>
                    <span class="text-emerald-400">{{ book.title }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        :href="`/reader/book/${book.slug}`"
                        class="rounded-xl border border-sky-500/20 px-5 py-2.5 text-sky-400 transition hover:border-sky-500/50"
                    >
                        قراءة
                    </Link>
                    <Link
                        v-if="canAccessStudio"
                        :href="`/studio/book/${book.slug}`"
                        class="rounded-xl border border-amber-500/20 px-5 py-2.5 text-amber-400 transition hover:border-amber-500/50"
                    >
                        تحرير في الأستوديو
                    </Link>
                    <Link
                        v-if="canCurate"
                        :href="`/books/${book.id}/edit`"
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
                        {{ book.title.slice(0, 1) }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-3">
                            <h1 class="text-3xl font-black text-white">{{ book.title }}</h1>
                            <span
                                class="rounded-full border px-3 py-1 text-xs font-bold"
                                :class="statusClasses[book.status] ?? 'border-white/10 text-gray-500'"
                            >
                                {{ statusLabels[book.status] ?? book.status }}
                            </span>
                            <span
                                v-if="book.is_featured"
                                class="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-400"
                            >
                                مميز
                            </span>
                            <span
                                v-if="book.is_restricted"
                                class="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-400"
                            >
                                محظور
                            </span>
                        </div>
                        <p class="mt-1 text-sm text-gray-500">
                            {{ book.subtitle ?? 'بدون عنوان فرعي' }} · {{ book.slug }}
                        </p>
                        <p class="mt-2 text-sm text-gray-400">
                            المؤلف: <span class="font-bold text-gray-300">{{ book.author ?? '—' }}</span>
                        </p>
                        <div v-if="book.authors.length" class="mt-3 flex flex-wrap gap-2 text-xs font-bold">
                            <Link
                                v-for="author in book.authors"
                                :key="author.id"
                                :href="`/authors/${author.id}`"
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1 text-emerald-400 transition hover:border-emerald-500/50"
                            >
                                {{ author.full_name }}
                            </Link>
                        </div>
                        <div v-if="book.categories.length" class="mt-2 flex flex-wrap gap-2 text-xs font-bold">
                            <Link
                                v-for="category in book.categories"
                                :key="category.id"
                                :href="`/categories/${category.id}`"
                                class="rounded-full border border-white/10 px-3 py-1 text-gray-400 transition hover:border-white/30"
                            >
                                {{ category.name }}
                            </Link>
                        </div>
                        <p v-if="book.description" class="mt-4 leading-relaxed text-gray-300">
                            {{ book.description }}
                        </p>
                        <p v-else class="mt-4 text-sm text-gray-600">لا يوجد وصف لهذا الكتاب.</p>
                    </div>
                </div>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف التسلسلي</dt>
                        <dd class="mt-1 font-black text-white">{{ book.serial_number }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المجلدات</dt>
                        <dd class="mt-1 font-black text-white">{{ book.volumes_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الصفحات</dt>
                        <dd class="mt-1 font-black text-white">{{ book.pages_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">سنة وفاة المؤلف</dt>
                        <dd class="mt-1 font-black text-white">{{ book.author_death_hijri_year ?? '—' }}</dd>
                    </div>
                </dl>
            </section>

            <section class="grid gap-6 sm:grid-cols-2">
                <div class="rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-4 text-lg font-black text-white">المعرّفات والتصنيف</h2>
                    <dl class="space-y-3 text-sm">
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">ISBN</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ book.isbn ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">العنوان الأصلي</dt>
                            <dd class="font-bold text-white">{{ book.original_title ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">تصنيف ديوي</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ book.ddc_number ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">تصنيف LC</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ book.lc_classification ?? '—' }}</dd>
                        </div>
                    </dl>
                </div>

                <div class="rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-4 text-lg font-black text-white">الملفات</h2>
                    <dl class="space-y-3 text-sm">
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الغلاف</dt>
                            <dd class="max-w-[60%] truncate font-bold text-white" dir="ltr">
                                {{ book.cover_path ?? '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الملف</dt>
                            <dd class="max-w-[60%] truncate font-bold text-white" dir="ltr">
                                {{ book.file_path ?? '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">المشاهدات</dt>
                            <dd class="font-bold text-white">{{ book.views_count }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الاقتباسات</dt>
                            <dd class="font-bold text-white">{{ book.citations_count }}</dd>
                        </div>
                    </dl>
                </div>
            </section>

            <section v-if="book.abstract_text" class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-3 text-lg font-black text-white">الملخص</h2>
                <p class="leading-relaxed text-gray-300">{{ book.abstract_text }}</p>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import { useResourceAuth } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface Book {
    id: string;
    serial_number: number;
    title: string;
    subtitle: string | null;
    original_title: string | null;
    slug: string;
    isbn: string | null;
    author: string | null;
    author_death_hijri_year: number | null;
    volumes_count: number;
    pages_count: number;
    status: string;
    is_restricted: boolean;
    ddc_number: string | null;
    lc_classification: string | null;
    abstract_text: string | null;
    description: string | null;
    cover_path: string | null;
    file_path: string | null;
    is_featured: boolean;
    views_count: number;
    citations_count: number;
    authors: { id: string; full_name: string }[];
    categories: { id: string; name: string }[];
}

const props = defineProps<{ book: Book }>();

const { canCurate, canSoftDelete } = useResourceAuth();

const page = usePage<{
    auth?: { user?: { can?: { access_studio?: boolean } } | null };
}>();

const canAccessStudio = computed(() => Boolean(page.props.auth?.user?.can?.access_studio));

const statusLabels: Record<string, string> = {
    draft: 'مسودة',
    transcribed: 'مفرّغ',
    verified: 'موثّق',
    revised: 'مراجع',
    curriculum: 'منهجي',
    scholarly: 'بحثي',
    published: 'منشور',
};

const statusClasses: Record<string, string> = {
    draft: 'border-white/10 bg-white/5 text-gray-400',
    transcribed: 'border-sky-500/20 bg-sky-500/10 text-sky-400',
    verified: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
    revised: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
    curriculum: 'border-violet-500/20 bg-violet-500/10 text-violet-400',
    scholarly: 'border-purple-500/20 bg-purple-500/10 text-purple-400',
    published: 'border-teal-500/20 bg-teal-500/10 text-teal-400',
};

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف الكتاب «${props.book.title}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/books/${props.book.id}`);
};
</script>
