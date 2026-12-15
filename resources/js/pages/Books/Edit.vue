<template>
    <AppLayout :title="`تعديل: ${book.title}`">
        <div class="mx-auto max-w-3xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-emerald-400">تعديل بيانات الكتاب</h1>
                <Link :href="`/books/${book.id}`" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للتفاصيل
                </Link>
            </div>

            <form class="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2 sm:col-span-2">
                        <label for="title" class="text-sm font-medium text-gray-300">عنوان الكتاب</label>
                        <input
                            id="title"
                            v-model="form.title"
                            type="text"
                            required
                            autofocus
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.title" class="text-xs text-red-400">{{ form.errors.title }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="subtitle" class="text-sm font-medium text-gray-300">العنوان الفرعي</label>
                        <input
                            id="subtitle"
                            v-model="form.subtitle"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.subtitle" class="text-xs text-red-400">{{ form.errors.subtitle }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="original_title" class="text-sm font-medium text-gray-300">العنوان الأصلي</label>
                        <input
                            id="original_title"
                            v-model="form.original_title"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.original_title" class="text-xs text-red-400">
                            {{ form.errors.original_title }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="isbn" class="text-sm font-medium text-gray-300">ISBN</label>
                        <input
                            id="isbn"
                            v-model="form.isbn"
                            type="text"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.isbn" class="text-xs text-red-400">{{ form.errors.isbn }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="author" class="text-sm font-medium text-gray-300">المؤلف (نصي)</label>
                        <input
                            id="author"
                            v-model="form.author"
                            type="text"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.author" class="text-xs text-red-400">{{ form.errors.author }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="status" class="text-sm font-medium text-gray-300">الحالة التحريرية</label>
                        <select
                            id="status"
                            v-model="form.status"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option v-for="status in statuses" :key="status.value" :value="status.value">
                                {{ status.label }}
                            </option>
                        </select>
                        <p v-if="form.errors.status" class="text-xs text-red-400">{{ form.errors.status }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="author_death_hijri_year" class="text-sm font-medium text-gray-300">
                            سنة وفاة المؤلف (هجري)
                        </label>
                        <input
                            id="author_death_hijri_year"
                            v-model="form.author_death_hijri_year"
                            type="number"
                            min="1"
                            max="1500"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.author_death_hijri_year" class="text-xs text-red-400">
                            {{ form.errors.author_death_hijri_year }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="volumes_count" class="text-sm font-medium text-gray-300">عدد المجلدات</label>
                        <input
                            id="volumes_count"
                            v-model="form.volumes_count"
                            type="number"
                            min="1"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.volumes_count" class="text-xs text-red-400">
                            {{ form.errors.volumes_count }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="pages_count" class="text-sm font-medium text-gray-300">عدد الصفحات</label>
                        <input
                            id="pages_count"
                            v-model="form.pages_count"
                            type="number"
                            min="0"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.pages_count" class="text-xs text-red-400">
                            {{ form.errors.pages_count }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="ddc_number" class="text-sm font-medium text-gray-300">تصنيف ديوي (DDC)</label>
                        <input
                            id="ddc_number"
                            v-model="form.ddc_number"
                            type="text"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.ddc_number" class="text-xs text-red-400">{{ form.errors.ddc_number }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="lc_classification" class="text-sm font-medium text-gray-300">
                            تصنيف مكتبة الكونغرس
                        </label>
                        <input
                            id="lc_classification"
                            v-model="form.lc_classification"
                            type="text"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.lc_classification" class="text-xs text-red-400">
                            {{ form.errors.lc_classification }}
                        </p>
                    </div>

                    <div class="space-y-2">
                        <label for="cover_path" class="text-sm font-medium text-gray-300">مسار الغلاف</label>
                        <input
                            id="cover_path"
                            v-model="form.cover_path"
                            type="text"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.cover_path" class="text-xs text-red-400">{{ form.errors.cover_path }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="file_path" class="text-sm font-medium text-gray-300">مسار الملف</label>
                        <input
                            id="file_path"
                            v-model="form.file_path"
                            type="text"
                            dir="ltr"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        />
                        <p v-if="form.errors.file_path" class="text-xs text-red-400">{{ form.errors.file_path }}</p>
                    </div>
                </div>

                <div class="space-y-2">
                    <label for="abstract_text" class="text-sm font-medium text-gray-300">الملخص</label>
                    <textarea
                        id="abstract_text"
                        v-model="form.abstract_text"
                        rows="3"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.abstract_text" class="text-xs text-red-400">{{ form.errors.abstract_text }}</p>
                </div>

                <div class="space-y-2">
                    <label for="description" class="text-sm font-medium text-gray-300">الوصف</label>
                    <textarea
                        id="description"
                        v-model="form.description"
                        rows="5"
                        class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                    />
                    <p v-if="form.errors.description" class="text-xs text-red-400">{{ form.errors.description }}</p>
                </div>

                <div class="grid gap-5 sm:grid-cols-2">
                    <div class="space-y-2">
                        <label for="author_ids" class="text-sm font-medium text-gray-300">المؤلفون المرتبطون</label>
                        <select
                            id="author_ids"
                            v-model="form.author_ids"
                            multiple
                            size="6"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option v-for="author in authors" :key="author.id" :value="author.id">
                                {{ author.label }}
                            </option>
                        </select>
                        <p v-if="form.errors.author_ids" class="text-xs text-red-400">{{ form.errors.author_ids }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="category_ids" class="text-sm font-medium text-gray-300">التصنيفات المرتبطة</label>
                        <select
                            id="category_ids"
                            v-model="form.category_ids"
                            multiple
                            size="6"
                            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                        >
                            <option v-for="category in categories" :key="category.id" :value="category.id">
                                {{ category.label }}
                            </option>
                        </select>
                        <p v-if="form.errors.category_ids" class="text-xs text-red-400">
                            {{ form.errors.category_ids }}
                        </p>
                    </div>
                </div>

                <div class="flex flex-wrap gap-6">
                    <label class="flex items-center gap-3 text-sm text-gray-300">
                        <input
                            v-model="form.is_restricted"
                            type="checkbox"
                            class="h-4 w-4 rounded border-white/20 bg-black/20 text-emerald-500 focus:ring-emerald-500/50"
                        />
                        محظور الوصول
                    </label>
                    <label class="flex items-center gap-3 text-sm text-gray-300">
                        <input
                            v-model="form.is_featured"
                            type="checkbox"
                            class="h-4 w-4 rounded border-white/20 bg-black/20 text-emerald-500 focus:ring-emerald-500/50"
                        />
                        كتاب مميز
                    </label>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        :href="`/books/${book.id}`"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث الكتاب' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';

import AppLayout from '../../layouts/AppLayout.vue';

interface StatusOption {
    value: string;
    label: string;
}

interface SelectOption {
    id: string;
    label: string;
}

interface AuthorEntry {
    id: string;
    full_name: string;
}

interface CategoryEntry {
    id: string;
    name: string;
}

interface Book {
    id: string;
    title: string;
    subtitle: string | null;
    original_title: string | null;
    isbn: string | null;
    author: string | null;
    status: string;
    author_death_hijri_year: number | null;
    volumes_count: number;
    pages_count: number;
    ddc_number: string | null;
    lc_classification: string | null;
    cover_path: string | null;
    file_path: string | null;
    abstract_text: string | null;
    description: string | null;
    is_restricted: boolean;
    is_featured: boolean;
    authors: AuthorEntry[];
    categories: CategoryEntry[];
}

const props = defineProps<{
    book: Book;
    statuses: StatusOption[];
    authors: SelectOption[];
    categories: SelectOption[];
}>();

const form = useForm({
    title: props.book.title,
    subtitle: props.book.subtitle ?? '',
    original_title: props.book.original_title ?? '',
    isbn: props.book.isbn ?? '',
    author: props.book.author ?? '',
    status: props.book.status,
    author_death_hijri_year: (props.book.author_death_hijri_year ?? '') as string | number,
    volumes_count: props.book.volumes_count as string | number,
    pages_count: props.book.pages_count as string | number,
    ddc_number: props.book.ddc_number ?? '',
    lc_classification: props.book.lc_classification ?? '',
    cover_path: props.book.cover_path ?? '',
    file_path: props.book.file_path ?? '',
    abstract_text: props.book.abstract_text ?? '',
    description: props.book.description ?? '',
    is_restricted: props.book.is_restricted,
    is_featured: props.book.is_featured,
    author_ids: props.book.authors.map((author) => author.id),
    category_ids: props.book.categories.map((category) => category.id),
});

const toNumber = (value: string | number) => (value === '' ? null : Number(value));

const submit = () =>
    form
        .transform((data) => ({
            ...data,
            author_death_hijri_year: toNumber(data.author_death_hijri_year),
            volumes_count: data.volumes_count === '' ? 1 : Number(data.volumes_count),
            pages_count: data.pages_count === '' ? 0 : Number(data.pages_count),
        }))
        .patch(`/books/${props.book.id}`);
</script>
