<template>
    <AppLayout :title="language.name_arabic">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/languages" class="transition hover:text-white">اللغات</Link>
                    <span>/</span>
                    <span class="text-emerald-400">{{ language.name_arabic }}</span>
                </nav>

                <div class="flex items-center gap-2 text-xs font-bold">
                    <Link
                        v-if="canCurate"
                        :href="`/languages/${language.id}/edit`"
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
                        class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-lg font-black text-emerald-400 uppercase"
                    >
                        {{ language.code }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <h1 class="text-3xl font-black text-white">{{ language.name_arabic }}</h1>
                        <p class="mt-1 text-sm text-gray-500">{{ language.name_native }}</p>
                        <div class="mt-3 flex flex-wrap gap-2">
                            <span
                                class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-bold text-gray-300"
                            >
                                {{ language.direction === 'rtl' ? 'من اليمين إلى اليسار' : 'من اليسار إلى اليمين' }}
                            </span>
                            <span
                                class="rounded-full border px-3 py-1 text-xs font-bold"
                                :class="
                                    language.is_active
                                        ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                                        : 'border-white/10 bg-white/5 text-gray-500'
                                "
                            >
                                {{ language.is_active ? 'مفعّلة' : 'معطّلة' }}
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <h2 class="mb-4 text-lg font-black text-white">الاستخدام في الأرشيف</h2>
                <dl class="grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الكتب</dt>
                        <dd class="mt-1 text-2xl font-black text-white">{{ usage.books }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المخطوطات</dt>
                        <dd class="mt-1 text-2xl font-black text-white">{{ usage.manuscripts }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الصوتيات</dt>
                        <dd class="mt-1 text-2xl font-black text-white">{{ usage.audios }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المرئيات</dt>
                        <dd class="mt-1 text-2xl font-black text-white">{{ usage.videos }}</dd>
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

interface Language {
    id: string;
    code: string;
    name_arabic: string;
    name_native: string;
    direction: 'rtl' | 'ltr';
    is_active: boolean;
}

const props = defineProps<{
    language: Language;

    usage: { books: number; manuscripts: number; audios: number; videos: number };
}>();

const { canCurate, canSoftDelete } = useResourceAuth();

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف اللغة «${props.language.name_arabic}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/languages/${props.language.id}`);
};
</script>
