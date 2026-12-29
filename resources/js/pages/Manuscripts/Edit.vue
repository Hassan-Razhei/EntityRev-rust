<template>
    <AppLayout title="تعديل مخطوطة">
        <div class="mx-auto max-w-4xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-amber-400">تعديل المخطوطة</h1>
                <Link href="/manuscripts" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للقائمة
                </Link>
            </div>

            <form class="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <section class="space-y-5">
                    <h2 class="border-b border-white/10 pb-2 text-sm font-black text-emerald-400">البيانات الأساسية</h2>

                    <div class="grid gap-5 sm:grid-cols-2">
                        <div class="space-y-2 sm:col-span-2">
                            <label for="title" class="text-sm font-medium text-gray-300">عنوان المخطوطة</label>
                            <input
                                id="title"
                                v-model="form.title"
                                type="text"
                                required
                                autofocus
                                class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                                placeholder="مثال: كتاب الشفاء"
                            />
                            <p v-if="form.errors.title" class="text-xs text-red-400">{{ form.errors.title }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="original_title" class="text-sm font-medium text-gray-300">العنوان الأصلي</label>
                            <input id="original_title" v-model="form.original_title" type="text" class="input" />
                            <p v-if="form.errors.original_title" class="text-xs text-red-400">{{ form.errors.original_title }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="work_code" class="text-sm font-medium text-gray-300">رمز المصنف</label>
                            <input id="work_code" v-model="form.work_code" type="text" dir="ltr" class="input" />
                            <p v-if="form.errors.work_code" class="text-xs text-red-400">{{ form.errors.work_code }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="copy_symbol" class="text-sm font-medium text-gray-300">رمز النسخة</label>
                            <input
                                id="copy_symbol"
                                v-model="form.copy_symbol"
                                type="text"
                                maxlength="20"
                                dir="auto"
                                class="input"
                                :aria-invalid="form.errors.copy_symbol ? 'true' : undefined"
                                :aria-describedby="
                                    [
                                        !form.work_code?.trim() ? 'copy_symbol_hint' : null,
                                        form.errors.copy_symbol ? 'copy_symbol_error' : null,
                                    ]
                                        .filter(Boolean)
                                        .join(' ') || undefined
                                "
                            />
                            <p
                                v-if="!form.work_code?.trim()"
                                id="copy_symbol_hint"
                                class="text-xs text-amber-400/80"
                            >
                                أدخل رمز المصنف أولًا؛ الرمز بلا مجموعة قد يفقد معناه.
                            </p>
                            <p
                                v-if="form.errors.copy_symbol"
                                id="copy_symbol_error"
                                role="alert"
                                class="text-xs text-red-400"
                            >
                                {{ form.errors.copy_symbol }}
                            </p>
                        </div>

                        <div class="space-y-2">
                            <label for="status" class="text-sm font-medium text-gray-300">الحالة التحريرية</label>
                            <select id="status" v-model="form.status" class="input">
                                <option v-for="option in statuses" :key="option.value" :value="option.value">
                                    {{ option.label }}
                                </option>
                            </select>
                            <p v-if="form.errors.status" class="text-xs text-red-400">{{ form.errors.status }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="completeness_status" class="text-sm font-medium text-gray-300">اكتمال النسخة</label>
                            <select id="completeness_status" v-model="form.completeness_status" class="input">
                                <option v-for="option in completeness_statuses" :key="option.value" :value="option.value">
                                    {{ option.label }}
                                </option>
                            </select>
                            <p v-if="form.errors.completeness_status" class="text-xs text-red-400">
                                {{ form.errors.completeness_status }}
                            </p>
                        </div>

                        <div class="space-y-2">
                            <label for="catalog_number" class="text-sm font-medium text-gray-300">رقم الفهرس</label>
                            <input id="catalog_number" v-model="form.catalog_number" type="text" dir="ltr" class="input" />
                            <p v-if="form.errors.catalog_number" class="text-xs text-red-400">{{ form.errors.catalog_number }}</p>
                        </div>
                    </div>
                </section>

                <section class="space-y-5">
                    <h2 class="border-b border-white/10 pb-2 text-sm font-black text-emerald-400">وصف النسخة</h2>

                    <div class="grid gap-5 sm:grid-cols-2">
                        <div class="space-y-2">
                            <label for="scribe" class="text-sm font-medium text-gray-300">الناسخ</label>
                            <input id="scribe" v-model="form.scribe" type="text" class="input" />
                            <p v-if="form.errors.scribe" class="text-xs text-red-400">{{ form.errors.scribe }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="copy_date" class="text-sm font-medium text-gray-300">تاريخ النسخ</label>
                            <input id="copy_date" v-model="form.copy_date" type="text" class="input" placeholder="مثال: 1050هـ" />
                            <p v-if="form.errors.copy_date" class="text-xs text-red-400">{{ form.errors.copy_date }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="copy_hijri_year" class="text-sm font-medium text-gray-300">سنة النسخ الهجرية</label>
                            <input id="copy_hijri_year" v-model="form.copy_hijri_year" type="number" min="1" max="1500" class="input" />
                            <p v-if="form.errors.copy_hijri_year" class="text-xs text-red-400">
                                {{ form.errors.copy_hijri_year }}
                            </p>
                        </div>

                        <div class="space-y-2">
                            <label for="century" class="text-sm font-medium text-gray-300">القرن</label>
                            <input id="century" v-model="form.century" type="number" min="1" max="21" class="input" />
                            <p v-if="form.errors.century" class="text-xs text-red-400">{{ form.errors.century }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="script_type" class="text-sm font-medium text-gray-300">نوع الخط</label>
                            <input id="script_type" v-model="form.script_type" type="text" class="input" placeholder="نسخ، ثلث، كوفي..." />
                            <p v-if="form.errors.script_type" class="text-xs text-red-400">{{ form.errors.script_type }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="material_type" class="text-sm font-medium text-gray-300">المادة</label>
                            <input id="material_type" v-model="form.material_type" type="text" class="input" placeholder="ورق، رق، كاغد..." />
                            <p v-if="form.errors.material_type" class="text-xs text-red-400">{{ form.errors.material_type }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="folios_count" class="text-sm font-medium text-gray-300">عدد الأوراق</label>
                            <input id="folios_count" v-model="form.folios_count" type="number" min="0" class="input" />
                            <p v-if="form.errors.folios_count" class="text-xs text-red-400">{{ form.errors.folios_count }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="pages_count" class="text-sm font-medium text-gray-300">عدد الصفحات</label>
                            <input id="pages_count" v-model="form.pages_count" type="number" min="0" class="input" />
                            <p v-if="form.errors.pages_count" class="text-xs text-red-400">{{ form.errors.pages_count }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="parts" class="text-sm font-medium text-gray-300">عدد الأجزاء</label>
                            <input
                                id="parts"
                                v-model="form.parts"
                                type="text"
                                maxlength="255"
                                class="input"
                                placeholder="مثال: جزآن"
                            />
                            <p v-if="form.errors.parts" class="text-xs text-red-400">{{ form.errors.parts }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="quires_count" class="text-sm font-medium text-gray-300">عدد الكراسات</label>
                            <input id="quires_count" v-model="form.quires_count" type="number" min="0" class="input" />
                            <p v-if="form.errors.quires_count" class="text-xs text-red-400">{{ form.errors.quires_count }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="lines_per_page" class="text-sm font-medium text-gray-300">الأسطر في الصفحة</label>
                            <input
                                id="lines_per_page"
                                v-model="form.lines_per_page"
                                type="number"
                                min="1"
                                class="input"
                            />
                            <p v-if="form.errors.lines_per_page" class="text-xs text-red-400">
                                {{ form.errors.lines_per_page }}
                            </p>
                        </div>
                    </div>
                </section>

                <section class="space-y-5">
                    <h2 class="border-b border-white/10 pb-2 text-sm font-black text-emerald-400">الحفظ والمصدر</h2>

                    <div class="grid gap-5 sm:grid-cols-2">
                        <div class="space-y-2">
                            <label for="book_id" class="text-sm font-medium text-gray-300">الكتاب المرتبط</label>
                            <select id="book_id" v-model="form.book_id" class="input">
                                <option value="">بدون كتاب</option>
                                <option v-for="book in books" :key="book.id" :value="book.id">{{ book.label }}</option>
                            </select>
                            <p v-if="form.errors.book_id" class="text-xs text-red-400">{{ form.errors.book_id }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="repository" class="text-sm font-medium text-gray-300">الدار / المكتبة</label>
                            <input id="repository" v-model="form.repository" type="text" class="input" />
                            <p v-if="form.errors.repository" class="text-xs text-red-400">{{ form.errors.repository }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="shelf_mark" class="text-sm font-medium text-gray-300">رقم الرف</label>
                            <input id="shelf_mark" v-model="form.shelf_mark" type="text" dir="ltr" class="input" />
                            <p v-if="form.errors.shelf_mark" class="text-xs text-red-400">{{ form.errors.shelf_mark }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="collection_name" class="text-sm font-medium text-gray-300">اسم المجموعة</label>
                            <input id="collection_name" v-model="form.collection_name" type="text" class="input" />
                            <p v-if="form.errors.collection_name" class="text-xs text-red-400">{{ form.errors.collection_name }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="country" class="text-sm font-medium text-gray-300">البلد</label>
                            <input id="country" v-model="form.country" type="text" class="input" />
                            <p v-if="form.errors.country" class="text-xs text-red-400">{{ form.errors.country }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="city" class="text-sm font-medium text-gray-300">المدينة</label>
                            <input id="city" v-model="form.city" type="text" class="input" />
                            <p v-if="form.errors.city" class="text-xs text-red-400">{{ form.errors.city }}</p>
                        </div>
                    </div>
                </section>

                <section class="space-y-5">
                    <h2 class="border-b border-white/10 pb-2 text-sm font-black text-emerald-400">النص والوصف</h2>

                    <div class="space-y-2">
                        <label for="incipit" class="text-sm font-medium text-gray-300">البداية (الاستهلال)</label>
                        <textarea id="incipit" v-model="form.incipit" rows="2" class="input" />
                        <p v-if="form.errors.incipit" class="text-xs text-red-400">{{ form.errors.incipit }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="explicit" class="text-sm font-medium text-gray-300">النهاية (الخاتمة)</label>
                        <textarea id="explicit" v-model="form.explicit" rows="2" class="input" />
                        <p v-if="form.errors.explicit" class="text-xs text-red-400">{{ form.errors.explicit }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="colophon" class="text-sm font-medium text-gray-300">الكولوفون</label>
                        <textarea id="colophon" v-model="form.colophon" rows="2" class="input" />
                        <p v-if="form.errors.colophon" class="text-xs text-red-400">{{ form.errors.colophon }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="inscriptions" class="text-sm font-medium text-gray-300">القيود والبلاغات</label>
                        <textarea id="inscriptions" v-model="form.inscriptions" rows="3" class="input" />
                        <p v-if="form.errors.inscriptions" class="text-xs text-red-400">{{ form.errors.inscriptions }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="description" class="text-sm font-medium text-gray-300">الوصف</label>
                        <textarea id="description" v-model="form.description" rows="4" class="input" />
                        <p v-if="form.errors.description" class="text-xs text-red-400">{{ form.errors.description }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="notes" class="text-sm font-medium text-gray-300">ملاحظات</label>
                        <textarea id="notes" v-model="form.notes" rows="2" class="input" />
                        <p v-if="form.errors.notes" class="text-xs text-red-400">{{ form.errors.notes }}</p>
                    </div>

                    <div class="grid gap-5 sm:grid-cols-2">
                        <FileUploadField
                            id="cover_path"
                            v-model="form.cover_path"
                            label="مسار الغلاف"
                            upload-label="رفع صورة الغلاف"
                            endpoint="/uploads/covers"
                            v-bind="IMAGE_UPLOAD_RULES"
                            :error="form.errors.cover_path"
                            @update:busy="coverUploading = $event"
                        />

                        <FileUploadField
                            id="file_path"
                            v-model="form.file_path"
                            label="مسار الملف"
                            upload-label="رفع ملف PDF"
                            endpoint="/uploads/manuscripts"
                            v-bind="PDF_UPLOAD_RULES"
                            :error="form.errors.file_path"
                            @update:busy="fileUploading = $event"
                        />
                    </div>
                </section>

                <section class="space-y-5">
                    <h2 class="border-b border-white/10 pb-2 text-sm font-black text-emerald-400">الروابط</h2>

                    <div class="grid gap-5 sm:grid-cols-2">
                        <div class="space-y-2">
                            <label for="author_ids" class="text-sm font-medium text-gray-300">المؤلفون المرتبطون</label>
                            <select id="author_ids" v-model="form.author_ids" multiple size="6" class="input">
                                <option v-for="author in authors" :key="author.id" :value="author.id">
                                    {{ author.label }}
                                </option>
                            </select>
                            <p v-if="form.errors.author_ids" class="text-xs text-red-400">{{ form.errors.author_ids }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="category_ids" class="text-sm font-medium text-gray-300">التصنيفات المرتبطة</label>
                            <select id="category_ids" v-model="form.category_ids" multiple size="6" class="input">
                                <option v-for="category in categories" :key="category.id" :value="category.id">
                                    {{ category.label }}
                                </option>
                            </select>
                            <p v-if="form.errors.category_ids" class="text-xs text-red-400">
                                {{ form.errors.category_ids }}
                            </p>
                        </div>
                    </div>
                </section>

                <div class="flex flex-wrap gap-6">
                    <label class="flex items-center gap-3 text-sm text-gray-300">
                        <input v-model="form.is_autograph" type="checkbox" class="checkbox" />
                        نسخة بخط المؤلف
                    </label>
                    <label class="flex items-center gap-3 text-sm text-gray-300">
                        <input v-model="form.is_verified" type="checkbox" class="checkbox" />
                        موثّقة
                    </label>
                    <label class="flex items-center gap-3 text-sm text-gray-300">
                        <input v-model="form.is_restricted" type="checkbox" class="checkbox" />
                        محظورة الوصول
                    </label>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        href="/manuscripts"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="form.processing || coverUploading || fileUploading"
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث المخطوطة' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, useForm } from '@inertiajs/vue3';
import { ref } from 'vue';

import FileUploadField from '../../components/shared/FileUploadField.vue';
import { IMAGE_UPLOAD_RULES, PDF_UPLOAD_RULES } from '../../composables/resourceUpload';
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
}

interface CategoryEntry {
    id: string;
}

interface Manuscript {
    id: string;
    title: string;
    original_title: string | null;
    work_code: string | null;
    copy_symbol: string | null;
    status: string;
    completeness_status: string;
    is_restricted: boolean;
    catalog_number: string | null;
    book_id: string | null;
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
    is_autograph: boolean;
    is_verified: boolean;
    authors: AuthorEntry[];
    categories: CategoryEntry[];
}

const props = defineProps<{
    manuscript: Manuscript;
    statuses: StatusOption[];
    completeness_statuses: StatusOption[];
    authors: SelectOption[];
    categories: SelectOption[];
    books: SelectOption[];
}>();

const form = useForm({
    title: props.manuscript.title,
    original_title: props.manuscript.original_title ?? '',
    work_code: props.manuscript.work_code ?? '',
    copy_symbol: props.manuscript.copy_symbol ?? '',
    status: props.manuscript.status,
    completeness_status: props.manuscript.completeness_status,
    is_restricted: props.manuscript.is_restricted,
    catalog_number: props.manuscript.catalog_number ?? '',
    book_id: props.manuscript.book_id ?? '',
    scribe: props.manuscript.scribe ?? '',
    copy_date: props.manuscript.copy_date ?? '',
    copy_hijri_year: (props.manuscript.copy_hijri_year ?? '') as string | number,
    century: (props.manuscript.century ?? '') as string | number,
    script_type: props.manuscript.script_type ?? '',
    material_type: props.manuscript.material_type ?? '',
    folios_count: (props.manuscript.folios_count ?? '') as string | number,
    pages_count: props.manuscript.pages_count as string | number,
    parts: props.manuscript.parts ?? '',
    quires_count: (props.manuscript.quires_count ?? '') as string | number,
    lines_per_page: (props.manuscript.lines_per_page ?? '') as string | number,
    repository: props.manuscript.repository ?? '',
    shelf_mark: props.manuscript.shelf_mark ?? '',
    collection_name: props.manuscript.collection_name ?? '',
    country: props.manuscript.country ?? '',
    city: props.manuscript.city ?? '',
    incipit: props.manuscript.incipit ?? '',
    explicit: props.manuscript.explicit ?? '',
    colophon: props.manuscript.colophon ?? '',
    inscriptions: props.manuscript.inscriptions ?? '',
    cover_path: props.manuscript.cover_path ?? '',
    file_path: props.manuscript.file_path ?? '',
    description: props.manuscript.description ?? '',
    notes: props.manuscript.notes ?? '',
    is_autograph: props.manuscript.is_autograph,
    is_verified: props.manuscript.is_verified,
    author_ids: props.manuscript.authors.map((author) => author.id),
    category_ids: props.manuscript.categories.map((category) => category.id),
});

const toNumber = (value: string | number) => (value === '' ? null : Number(value));

const coverUploading = ref(false);
const fileUploading = ref(false);

const submit = () =>
    form
        .transform((data) => ({
            ...data,
            copy_hijri_year: toNumber(data.copy_hijri_year),
            century: toNumber(data.century),
            folios_count: toNumber(data.folios_count),
            pages_count: data.pages_count === '' ? 0 : Number(data.pages_count),
            quires_count: toNumber(data.quires_count),
            lines_per_page: toNumber(data.lines_per_page),
            book_id: data.book_id || null,
        }))
        .patch(`/manuscripts/${props.manuscript.id}`);
</script>

<style scoped>
.input {
    width: 100%;
    border-radius: 0.75rem;
    border: 1px solid rgb(255 255 255 / 0.1);
    background: rgb(0 0 0 / 0.2);
    padding: 0.75rem 1rem;
    color: white;
    outline: none;
}

.input:focus {
    border-color: transparent;
    box-shadow: 0 0 0 2px rgb(16 185 129 / 0.5);
}

.checkbox {
    height: 1rem;
    width: 1rem;
    border-radius: 0.25rem;
    border: 1px solid rgb(255 255 255 / 0.2);
    background: rgb(0 0 0 / 0.2);
    color: rgb(16 185 129);
}
</style>
