<template>
    <AppLayout :title="category.name">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/categories" class="transition hover:text-white">التصنيفات</Link>
                    <template v-if="parent">
                        <span>/</span>
                        <Link :href="`/categories/${parent.id}`" class="transition hover:text-white">
                            {{ parent.name }}
                        </Link>
                    </template>
                    <span>/</span>
                    <span class="text-emerald-400">{{ category.name }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        v-if="canCurate"
                        :href="`/categories/${category.id}/edit`"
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
                        :style="category.color ? { color: category.color } : undefined"
                    >
                        {{ category.icon || category.name.slice(0, 1) }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <h1 class="text-3xl font-black text-white">{{ category.name }}</h1>
                        <p class="mt-1 text-sm text-gray-500">{{ category.slug }}</p>
                        <p v-if="category.description" class="mt-4 leading-relaxed text-gray-300">
                            {{ category.description }}
                        </p>
                        <p v-else class="mt-4 text-sm text-gray-600">لا يوجد وصف لهذا التصنيف.</p>
                    </div>
                </div>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف التسلسلي</dt>
                        <dd class="mt-1 font-black text-white">{{ category.serial_number }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">العمق</dt>
                        <dd class="mt-1 font-black text-white">{{ category.depth }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">ترتيب الظهور</dt>
                        <dd class="mt-1 font-black text-white">{{ category.order_index }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">التصنيف الأعلى</dt>
                        <dd class="mt-1 font-black text-white">
                            {{ parent?.name ?? 'بدون' }}
                        </dd>
                    </div>
                </dl>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 class="text-lg font-black text-white">المحتوى المرتبط</h2>
                        <p class="mt-1 text-xs font-bold text-gray-500">العناصر المصنّفة تحت هذا التصنيف حسب النوع</p>
                    </div>
                    <span
                        class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-black text-emerald-400"
                    >
                        الإجمالي: {{ totalContent }}
                    </span>
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                    <article
                        v-for="group in contentGroups"
                        :key="group.key"
                        class="rounded-2xl border border-white/10 bg-black/20 p-5"
                        :data-test="`content-group-${group.key}`"
                    >
                        <header class="flex items-center justify-between gap-2">
                            <h3 class="text-sm font-black text-white">{{ group.title }}</h3>
                            <span
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-black text-emerald-400"
                            >
                                {{ group.count }}
                            </span>
                        </header>

                        <ul v-if="group.items.length > 0" class="mt-3 space-y-2">
                            <li v-for="item in group.items" :key="item.id">
                                <Link
                                    :href="`${group.hrefPrefix}/${item.id}`"
                                    class="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-black/30 px-3 py-2 text-sm font-bold text-gray-300 transition hover:border-emerald-500/30 hover:text-white"
                                >
                                    <span class="truncate">{{ item.title }}</span>
                                    <span class="text-xs text-gray-600" aria-hidden="true">←</span>
                                </Link>
                            </li>
                        </ul>
                        <p v-else class="mt-3 text-xs font-bold text-gray-600">{{ group.empty }}</p>
                    </article>
                </div>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <div class="mb-4 flex items-center justify-between">
                    <h2 class="text-lg font-black text-white">التصنيفات الفرعية</h2>
                    <span class="rounded-full border border-white/10 px-3 py-1 text-xs font-bold text-gray-400">
                        {{ children.length }}
                    </span>
                </div>

                <div v-if="children.length" class="grid gap-3 sm:grid-cols-2">
                    <Link
                        v-for="child in children"
                        :key="child.id"
                        :href="`/categories/${child.id}`"
                        class="flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-5 py-4 transition hover:border-emerald-500/30"
                    >
                        <span class="flex items-center gap-3">
                            <span
                                class="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-xs font-black text-emerald-400"
                            >
                                {{ child.icon || child.name.slice(0, 1) }}
                            </span>
                            <span class="font-bold text-white">{{ child.name }}</span>
                        </span>
                        <span class="text-xs text-gray-500">{{ child.slug }}</span>
                    </Link>
                </div>
                <p v-else class="text-sm text-gray-500">لا توجد تصنيفات فرعية.</p>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { computed } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import { useResourceAuth } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface LinkedContent {
    id: string;
    title: string;
}

interface Category {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    icon: string | null;
    color: string | null;
    depth: number;
    order_index: number;
    serial_number: number;
    books_count: number;
    manuscripts_count: number;
    audios_count: number;
    videos_count: number;
    books: LinkedContent[];
    manuscripts: LinkedContent[];
    audios: LinkedContent[];
    videos: LinkedContent[];
}

const props = defineProps<{
    category: Category;

    parent: Category | null;
    children: Category[];
}>();

const { canCurate, canSoftDelete } = useResourceAuth();

const totalContent = computed(
    () =>
        props.category.books_count +
        props.category.manuscripts_count +
        props.category.audios_count +
        props.category.videos_count,
);

const contentGroups = computed(() => [
    {
        key: 'books',
        title: 'الكتب',
        hrefPrefix: '/books',
        count: props.category.books_count,
        items: props.category.books,
        empty: 'لا توجد كتب مرتبطة بهذا التصنيف.',
    },
    {
        key: 'manuscripts',
        title: 'المخطوطات',
        hrefPrefix: '/manuscripts',
        count: props.category.manuscripts_count,
        items: props.category.manuscripts,
        empty: 'لا توجد مخطوطات مرتبطة بهذا التصنيف.',
    },
    {
        key: 'audios',
        title: 'الصوتيات',
        hrefPrefix: '/audios',
        count: props.category.audios_count,
        items: props.category.audios,
        empty: 'لا توجد تسجيلات صوتية مرتبطة بهذا التصنيف.',
    },
    {
        key: 'videos',
        title: 'المرئيات',
        hrefPrefix: '/videos',
        count: props.category.videos_count,
        items: props.category.videos,
        empty: 'لا توجد تسجيلات مرئية مرتبطة بهذا التصنيف.',
    },
]);

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف التصنيف «${props.category.name}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/categories/${props.category.id}`);
};
</script>
