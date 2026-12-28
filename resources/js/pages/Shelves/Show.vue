<template>
    <AppLayout :title="shelf.name">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/shelves" class="transition hover:text-white">الرفوف</Link>
                    <span>/</span>
                    <span class="text-emerald-400">{{ shelf.name }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        v-if="canCurate"
                        :href="`/shelves/${shelf.id}/edit`"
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
                <h1 class="text-3xl font-black text-white">{{ shelf.name }}</h1>
                <p class="mt-1 text-sm text-gray-500">{{ shelf.slug }}</p>
                <p v-if="shelf.description" class="mt-4 leading-relaxed text-gray-300">{{ shelf.description }}</p>
                <p v-else class="mt-4 text-sm text-gray-600">لا يوجد وصف لهذا الرف.</p>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المكتبة</dt>
                        <dd class="mt-1 font-black text-white">{{ shelf.library_name ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">القاعة</dt>
                        <dd class="mt-1 font-black text-white">{{ shelf.hall_name ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">رقم الخزانة</dt>
                        <dd class="mt-1 font-black text-white">{{ shelf.cabinet_number ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">رقم الرف</dt>
                        <dd class="mt-1 font-black text-white">{{ shelf.shelf_number ?? '—' }}</dd>
                    </div>
                </dl>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-4 text-lg font-black text-white">المقتنيات ({{ shelf.versions.length }})</h2>
                <ul v-if="shelf.versions.length" class="divide-y divide-white/5">
                    <li
                        v-for="version in shelf.versions"
                        :key="version.id"
                        class="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                        <span class="font-bold text-gray-200">{{ version.title ?? 'نسخة بدون عنوان' }}</span>
                        <span class="text-xs text-gray-500">
                            {{ version.publisher?.name ?? 'ناشر غير محدد' }} · الطبعة {{ version.edition_number }}
                        </span>
                    </li>
                </ul>
                <p v-else class="text-sm text-gray-600">لا توجد نسخ محفوظة على هذا الرف.</p>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';

import { confirmAction } from '../../composables/confirmDialog';
import { useResourceAuth } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

interface Shelf {
    id: string;
    name: string;
    slug: string;
    library_name: string | null;
    hall_name: string | null;
    cabinet_number: string | null;
    shelf_number: string | null;
    description: string | null;
    versions: {
        id: string;
        title: string | null;
        edition_number: number;
        publisher: { id: string; name: string } | null;
    }[];
}

const props = defineProps<{ shelf: Shelf }>();

const { canCurate, canSoftDelete } = useResourceAuth();

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف الرف «${props.shelf.name}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/shelves/${props.shelf.id}`);
};
</script>
