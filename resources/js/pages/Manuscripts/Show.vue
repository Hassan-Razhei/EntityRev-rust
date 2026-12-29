<template>
    <AppLayout :title="manuscript.title">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/manuscripts" class="transition hover:text-white">المخطوطات</Link>
                    <span>/</span>
                    <span class="text-amber-400">{{ manuscript.title }}</span>
                </nav>

                <div class="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <Link
                        :href="`/reader/manuscript/${manuscript.slug}`"
                        class="rounded-xl border border-sky-500/20 px-5 py-2.5 text-sky-400 transition hover:border-sky-500/50"
                    >
                        قراءة
                    </Link>
                    <Link
                        :href="`/manuscripts/${manuscript.id}/viewer`"
                        class="rounded-xl border border-indigo-500/20 px-5 py-2.5 text-indigo-400 transition hover:border-indigo-500/50"
                        title="فتح العارض ومقارنة النسخ"
                    >
                        العارض
                    </Link>
                    <Link
                        v-if="canAccessStudio"
                        :href="`/studio/manuscript/${manuscript.slug}`"
                        class="rounded-xl border border-amber-500/20 px-5 py-2.5 text-amber-400 transition hover:border-amber-500/50"
                    >
                        تحرير في الأستوديو
                    </Link>
                    <Link
                        v-if="canCurate"
                        :href="`/manuscripts/${manuscript.id}/edit`"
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
                        class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-amber-500/20 bg-amber-500/10 text-2xl font-black text-amber-400"
                    >
                        {{ manuscript.title.slice(0, 1) }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-3">
                            <h1 class="text-3xl font-black text-white">{{ manuscript.title }}</h1>
                            <span
                                class="rounded-full border px-3 py-1 text-xs font-bold"
                                :class="statusClasses[manuscript.status] ?? 'border-white/10 text-gray-500'"
                            >
                                {{ statusLabel(manuscript.status) }}
                            </span>
                            <span
                                v-if="manuscript.is_verified"
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                            >
                                موثّقة
                            </span>
                            <span
                                v-if="manuscript.is_autograph"
                                class="rounded-full border border-sky-500/20 bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-400"
                            >
                                بخط المؤلف
                            </span>
                            <span
                                v-if="manuscript.is_restricted"
                                class="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-400"
                            >
                                محظورة
                            </span>
                        </div>
                        <p class="mt-1 text-sm text-gray-500">
                            {{ manuscript.original_title ?? 'بدون عنوان أصلي' }} · {{ manuscript.slug }}
                        </p>
                        <p class="mt-2 text-sm text-gray-400">
                            الناسخ: <span class="font-bold text-gray-300">{{ manuscript.scribe ?? '—' }}</span>
                        </p>
                        <div v-if="manuscript.authors.length" class="mt-3 flex flex-wrap gap-2 text-xs font-bold">
                            <Link
                                v-for="author in manuscript.authors"
                                :key="author.id"
                                :href="`/authors/${author.id}`"
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1 text-emerald-400 transition hover:border-emerald-500/50"
                            >
                                {{ author.full_name }}
                            </Link>
                        </div>
                        <div v-if="manuscript.categories.length" class="mt-2 flex flex-wrap gap-2 text-xs font-bold">
                            <Link
                                v-for="category in manuscript.categories"
                                :key="category.id"
                                :href="`/categories/${category.id}`"
                                class="rounded-full border border-white/10 px-3 py-1 text-gray-400 transition hover:border-white/30"
                            >
                                {{ category.name }}
                            </Link>
                        </div>
                    </div>
                </div>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-4">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المعرّف التسلسلي</dt>
                        <dd class="mt-1 font-black text-white">{{ formatSerial(manuscript.serial_number) }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الصفحات</dt>
                        <dd class="mt-1 font-black text-white">{{ manuscript.pages_count }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الأوراق</dt>
                        <dd class="mt-1 font-black text-white">{{ manuscript.folios_count ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">القرن</dt>
                        <dd class="mt-1 font-black text-white">{{ manuscript.century ?? '—' }}</dd>
                    </div>
                </dl>
            </section>

            <section class="grid gap-6 sm:grid-cols-2">
                <div class="rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-4 text-lg font-black text-white">وصف النسخة</h2>
                    <dl class="space-y-3 text-sm">
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">رمز النسخة</dt>
                            <dd class="font-bold text-white" dir="auto">{{ manuscript.copy_symbol ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">اكتمال النسخة</dt>
                            <dd class="font-bold text-white">
                                {{ completenessLabel(manuscript.completeness_status) }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">تاريخ النسخ</dt>
                            <dd class="font-bold text-white">{{ manuscript.copy_date ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">سنة النسخ الهجرية</dt>
                            <dd class="font-bold text-white">{{ manuscript.copy_hijri_year ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">نوع الخط</dt>
                            <dd class="font-bold text-white">{{ manuscript.script_type ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">المادة</dt>
                            <dd class="font-bold text-white">{{ manuscript.material_type ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">عدد الأجزاء</dt>
                            <dd class="font-bold text-white">{{ manuscript.parts ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">عدد الكراسات</dt>
                            <dd class="font-bold text-white">{{ manuscript.quires_count ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الأسطر في الصفحة</dt>
                            <dd class="font-bold text-white">{{ manuscript.lines_per_page ?? '—' }}</dd>
                        </div>
                    </dl>
                </div>

                <div class="rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-4 text-lg font-black text-white">الحفظ والمصدر</h2>
                    <dl class="space-y-3 text-sm">
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الدار / المكتبة</dt>
                            <dd class="max-w-[60%] truncate font-bold text-white">
                                {{ manuscript.repository ?? '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">رقم الرف</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ manuscript.shelf_mark ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">المجموعة</dt>
                            <dd class="max-w-[60%] truncate font-bold text-white">
                                {{ manuscript.collection_name ?? '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">المدينة / البلد</dt>
                            <dd class="font-bold text-white">
                                {{ [manuscript.city, manuscript.country].filter(Boolean).join('، ') || '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الكتاب المرتبط</dt>
                            <dd class="max-w-[60%] truncate font-bold text-white">
                                <Link
                                    v-if="manuscript.book"
                                    :href="`/books/${manuscript.book.id}`"
                                    class="text-emerald-400 transition hover:text-emerald-300"
                                >
                                    {{ manuscript.book.title }}
                                </Link>
                                <span v-else>—</span>
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">المشاهدات</dt>
                            <dd class="font-bold text-white">{{ manuscript.views_count }}</dd>
                        </div>
                    </dl>
                </div>
            </section>

            <section class="grid gap-6 sm:grid-cols-2">
                <div v-if="manuscript.incipit" class="rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-3 text-lg font-black text-white">البداية</h2>
                    <p class="leading-relaxed text-gray-300">{{ manuscript.incipit }}</p>
                </div>
                <div v-if="manuscript.explicit" class="rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-3 text-lg font-black text-white">النهاية</h2>
                    <p class="leading-relaxed text-gray-300">{{ manuscript.explicit }}</p>
                </div>
            </section>

            <section v-if="manuscript.colophon" class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-3 text-lg font-black text-white">الكولوفون</h2>
                <p class="leading-relaxed text-gray-300">{{ manuscript.colophon }}</p>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-3 text-lg font-black text-white">القيود والبلاغات</h2>
                <p v-if="manuscript.inscriptions" class="leading-relaxed whitespace-pre-line text-gray-300">
                    {{ manuscript.inscriptions }}
                </p>
                <p v-else class="text-sm text-gray-500">—</p>
            </section>

            <section v-if="manuscript.description" class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-3 text-lg font-black text-white">الوصف</h2>
                <p class="leading-relaxed text-gray-300">{{ manuscript.description }}</p>
            </section>

            <section v-if="manuscript.notes" class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-3 text-lg font-black text-white">ملاحظات</h2>
                <p class="leading-relaxed text-gray-300">{{ manuscript.notes }}</p>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-4 text-lg font-black text-white">الطبعات ({{ manuscript.versions.length }})</h2>
                <ul v-if="manuscript.versions.length" class="divide-y divide-white/5">
                    <li
                        v-for="version in manuscript.versions"
                        :key="version.id"
                        class="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                        <div>
                            <p class="font-bold text-white">{{ version.title ?? 'طبعة بدون عنوان' }}</p>
                            <p class="text-xs text-gray-500">
                                الطبعة {{ version.edition_number }} ·
                                {{ version.publisher?.name ?? 'ناشر غير محدد' }}
                                <template v-if="version.edition_gregorian_year">
                                    · {{ version.edition_gregorian_year }}
                                </template>
                            </p>
                        </div>
                        <div class="flex flex-wrap items-center gap-2 text-xs font-bold">
                            <span class="rounded-full border border-white/10 px-3 py-1 text-gray-400">
                                {{ version.format }}
                            </span>
                            <span class="rounded-full border border-sky-500/20 bg-sky-500/10 px-3 py-1 text-sky-400">
                                {{ version.ocr_status }}
                            </span>
                            <span v-if="version.pages_count" class="text-gray-500">
                                {{ version.pages_count }} صفحة
                            </span>
                        </div>
                    </li>
                </ul>
                <p v-else class="text-sm text-gray-600">لا توجد طبعات مسجلة لهذه المخطوطة.</p>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-4 text-lg font-black text-white">الملفات</h2>
                <dl class="space-y-3 text-sm">
                    <div class="flex items-center justify-between gap-4">
                        <dt class="text-gray-500">الغلاف</dt>
                        <dd class="max-w-[60%] truncate font-bold text-white" dir="ltr">
                            {{ manuscript.cover_path ?? '—' }}
                        </dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                        <dt class="text-gray-500">الملف</dt>
                        <dd class="max-w-[60%] truncate font-bold text-white" dir="ltr">
                            {{ manuscript.file_path ?? '—' }}
                        </dd>
                    </div>
                </dl>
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

interface StatusOption {
    value: string;
    label: string;
}

interface Manuscript {
    id: string;
    serial_number: number;
    title: string;
    original_title: string | null;
    copy_symbol: string | null;
    slug: string;
    status: string;
    completeness_status: string;
    scribe: string | null;
    copy_date: string | null;
    copy_hijri_year: number | null;
    century: number | null;
    script_type: string | null;
    material_type: string | null;
    folios_count: number | null;
    pages_count: number;
    parts: string | null;
    quires_count: number | null;
    lines_per_page: number | null;
    repository: string | null;
    shelf_mark: string | null;
    collection_name: string | null;
    country: string | null;
    city: string | null;
    incipit: string | null;
    explicit: string | null;
    colophon: string | null;
    inscriptions: string | null;
    cover_path: string | null;
    file_path: string | null;
    description: string | null;
    notes: string | null;
    is_verified: boolean;
    is_autograph: boolean;
    is_restricted: boolean;
    views_count: number;
    authors: { id: string; full_name: string }[];
    categories: { id: string; name: string }[];
    book: { id: string; title: string } | null;
    versions: {
        id: string;
        title: string | null;
        edition_number: number;
        edition_gregorian_year: number | null;
        pages_count: number | null;
        format: string;
        ocr_status: string;
        publisher: { id: string; name: string } | null;
    }[];
}

const props = defineProps<{
    manuscript: Manuscript;

    statuses?: StatusOption[];
}>();

const { canCurate, canSoftDelete } = useResourceAuth();

const page = usePage<{
    auth?: { user?: { can?: { access_studio?: boolean } } | null };
}>();

const canAccessStudio = computed(() => Boolean(page.props.auth?.user?.can?.access_studio));

const statusClasses: Record<string, string> = {
    draft: 'border-white/10 bg-white/5 text-gray-400',
    typeset: 'border-sky-500/20 bg-sky-500/10 text-sky-400',
    collated: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
    edited: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
    published: 'border-teal-500/20 bg-teal-500/10 text-teal-400',
};

const statusLabels: Record<string, string> = {
    draft: 'مسودة',
    typeset: 'مصفوف',
    collated: 'مقابل',
    edited: 'محقق',
    published: 'منشور',
};

const completenessLabels: Record<string, string> = {
    complete: 'كاملة',
    fragment: 'شذرة',
    incomplete_beginning: 'ناقصة البداية',
    incomplete_end: 'ناقصة النهاية',
    mutilated: 'ممزقة',
};

const statusLabel = (value: string) =>
    props.statuses?.find((option) => option.value === value)?.label ?? statusLabels[value] ?? value;

const completenessLabel = (value: string) => completenessLabels[value] ?? value;

const formatSerial = (value: number) => `#${String(value).padStart(5, '0')}`;

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف المخطوطة «${props.manuscript.title}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/manuscripts/${props.manuscript.id}`);
};
</script>
