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
                        :href="`/categories/${category.id}/edit`"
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

import { confirmAction } from '../../composables/confirmDialog';
import AppLayout from '../../layouts/AppLayout.vue';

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
}

const props = defineProps<{
    category: Category;
    parent: Category | null;
    children: Category[];
}>();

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
