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
                        v-if="canCurate"
                        :href="`/collections/${collection.id}/edit`"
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
                <div class="flex flex-wrap items-center gap-3">
                    <h1 class="text-3xl font-black text-white">{{ collection.name }}</h1>
                    <span
                        v-if="collection.is_public"
                        class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                    >
                        عامة
                    </span>
                    <span v-else class="rounded-full border border-white/10 px-3 py-1 text-xs font-bold text-gray-500">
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

            <section class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 class="text-xl font-black text-white">محتويات المجموعة</h2>
                        <p class="mt-1 text-xs font-bold text-gray-500">العناصر المرتبطة بهذه المجموعة حسب النوع</p>
                    </div>
                    <button
                        v-if="canCurate"
                        type="button"
                        class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-2.5 text-xs font-black text-emerald-300 transition hover:border-emerald-500/50 hover:bg-emerald-500/20"
                        @click="attachOpen = true"
                    >
                        إضافة عنصر
                    </button>
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                    <article
                        v-for="group in contentGroups"
                        :key="group.key"
                        class="rounded-2xl border border-white/10 bg-white/5 p-5"
                        :data-test="`content-group-${group.key}`"
                    >
                        <header class="flex items-center justify-between gap-2">
                            <h3 class="text-sm font-black text-white">{{ group.title }}</h3>
                            <span
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-black text-emerald-400"
                            >
                                {{ group.items.length }}
                            </span>
                        </header>

                        <ul v-if="group.items.length > 0" class="mt-3 space-y-2">
                            <li v-for="item in group.items" :key="item.id">
                                <Link
                                    :href="`${group.hrefPrefix}/${item.id}`"
                                    class="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-black/20 px-3 py-2 text-sm font-bold text-gray-300 transition hover:border-emerald-500/30 hover:text-white"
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

            <AttachEntityModal
                :open="attachOpen"
                target-type="collection"
                :target-id="collection.id"
                :target-label="collection.name"
                :entities="entities"
                @close="attachOpen = false"
                @attached="reloadAfterAttach"
            />
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

import AttachEntityModal from '../../components/resources/AttachEntityModal.vue';
import { confirmAction } from '../../composables/confirmDialog';
import { useResourceAuth } from '../../composables/resourceIndex';
import AppLayout from '../../layouts/AppLayout.vue';

type AttachEntityType = 'book' | 'manuscript' | 'audio' | 'video';

interface LinkedContent {
    id: string;
    title: string;
}

interface EntityOption {
    entity_type: AttachEntityType;
    entity_type_label: string;
    id: string;
    label: string;
}

interface Collection {
    id: string;
    serial_number: number;
    name: string;
    slug: string | null;
    description: string | null;
    is_public: boolean;
    items_count: number;
    user: { id: string; name: string } | null;
    books: LinkedContent[];
    manuscripts: LinkedContent[];
    audios: LinkedContent[];
    videos: LinkedContent[];
}

const props = defineProps<{
    collection: Collection;

    entities: EntityOption[];
}>();

const { canCurate, canSoftDelete } = useResourceAuth();

const attachOpen = ref(false);

const contentGroups = computed(() => [
    {
        key: 'books',
        title: 'الكتب',
        hrefPrefix: '/books',
        items: props.collection.books,
        empty: 'لا توجد كتب مضافة إلى هذه المجموعة.',
    },
    {
        key: 'manuscripts',
        title: 'المخطوطات',
        hrefPrefix: '/manuscripts',
        items: props.collection.manuscripts,
        empty: 'لا توجد مخطوطات مضافة إلى هذه المجموعة.',
    },
    {
        key: 'audios',
        title: 'الصوتيات',
        hrefPrefix: '/audios',
        items: props.collection.audios,
        empty: 'لا توجد تسجيلات صوتية مضافة إلى هذه المجموعة.',
    },
    {
        key: 'videos',
        title: 'المرئيات',
        hrefPrefix: '/videos',
        items: props.collection.videos,
        empty: 'لا توجد تسجيلات مرئية مضافة إلى هذه المجموعة.',
    },
]);

const reloadAfterAttach = () => {
    router.reload({ only: ['collection'] });
};

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف المجموعة «${props.collection.name}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/collections/${props.collection.id}`);
};
</script>
