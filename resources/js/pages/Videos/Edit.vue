<template>
    <AppLayout title="تعديل مرئية">
        <div class="mx-auto max-w-4xl">
            <div class="mb-6 flex items-center justify-between">
                <h1 class="text-2xl font-black text-sky-400">تعديل المرئية</h1>
                <Link href="/videos" class="text-xs font-bold text-gray-400 transition hover:text-white">
                    رجوع للقائمة
                </Link>
            </div>

            <form class="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-8" @submit.prevent="submit">
                <section class="space-y-5">
                    <h2 class="border-b border-white/10 pb-2 text-sm font-black text-emerald-400">البيانات الأساسية</h2>

                    <div class="grid gap-5 sm:grid-cols-2">
                        <div class="space-y-2 sm:col-span-2">
                            <label for="title" class="text-sm font-medium text-gray-300">عنوان المرئية</label>
                            <input
                                id="title"
                                v-model="form.title"
                                type="text"
                                required
                                autofocus
                                class="input"
                                placeholder="مثال: المحاضرة الأولى في أصول الفقه"
                            />
                            <p v-if="form.errors.title" class="text-xs text-red-400">{{ form.errors.title }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="subtitle" class="text-sm font-medium text-gray-300">العنوان الفرعي</label>
                            <input id="subtitle" v-model="form.subtitle" type="text" class="input" />
                            <p v-if="form.errors.subtitle" class="text-xs text-red-400">{{ form.errors.subtitle }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="event_code" class="text-sm font-medium text-gray-300">رمز الحدث</label>
                            <input id="event_code" v-model="form.event_code" type="text" dir="ltr" class="input" />
                            <p v-if="form.errors.event_code" class="text-xs text-red-400">
                                {{ form.errors.event_code }}
                            </p>
                        </div>

                        <div class="space-y-2">
                            <label for="copy_symbol" class="text-sm font-medium text-gray-300">رمز التسجيل</label>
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
                                        !form.event_code?.trim() ? 'copy_symbol_hint' : null,
                                        form.errors.copy_symbol ? 'copy_symbol_error' : null,
                                    ]
                                        .filter(Boolean)
                                        .join(' ') || undefined
                                "
                            />
                            <p
                                v-if="!form.event_code?.trim()"
                                id="copy_symbol_hint"
                                class="text-xs text-amber-400/80"
                            >
                                أدخل رمز الحدث أولًا؛ الرمز بلا مجموعة قد يفقد معناه.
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
                            <label for="transcription_status" class="text-sm font-medium text-gray-300">حالة التفريغ</label>
                            <select id="transcription_status" v-model="form.transcription_status" class="input">
                                <option v-for="option in transcription_statuses" :key="option.value" :value="option.value">
                                    {{ option.label }}
                                </option>
                            </select>
                            <p v-if="form.errors.transcription_status" class="text-xs text-red-400">
                                {{ form.errors.transcription_status }}
                            </p>
                        </div>

                        <div class="space-y-2">
                            <label for="content_type" class="text-sm font-medium text-gray-300">نوع المحتوى</label>
                            <input id="content_type" v-model="form.content_type" type="text" dir="ltr" class="input" />
                            <p v-if="form.errors.content_type" class="text-xs text-red-400">{{ form.errors.content_type }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="speaker" class="text-sm font-medium text-gray-300">المتحدث / المُعد</label>
                            <input id="speaker" v-model="form.speaker" type="text" class="input" />
                            <p v-if="form.errors.speaker" class="text-xs text-red-400">{{ form.errors.speaker }}</p>
                        </div>
                    </div>
                </section>

                <section class="space-y-5">
                    <h2 class="border-b border-white/10 pb-2 text-sm font-black text-emerald-400">بيانات التسجيل</h2>

                    <div class="grid gap-5 sm:grid-cols-2">
                        <div class="space-y-2">
                            <label for="series_id" class="text-sm font-medium text-gray-300">السلسلة</label>
                            <select id="series_id" v-model="form.series_id" class="input">
                                <option value="">بدون سلسلة</option>
                                <option v-for="entry in series" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
                            </select>
                            <p v-if="form.errors.series_id" class="text-xs text-red-400">{{ form.errors.series_id }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="season_number" class="text-sm font-medium text-gray-300">رقم الموسم</label>
                            <input id="season_number" v-model="form.season_number" type="number" min="0" class="input" />
                            <p v-if="form.errors.season_number" class="text-xs text-red-400">{{ form.errors.season_number }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="episode_number" class="text-sm font-medium text-gray-300">رقم الحلقة</label>
                            <input id="episode_number" v-model="form.episode_number" type="number" min="0" class="input" />
                            <p v-if="form.errors.episode_number" class="text-xs text-red-400">
                                {{ form.errors.episode_number }}
                            </p>
                        </div>

                        <div class="space-y-2">
                            <label for="event_name" class="text-sm font-medium text-gray-300">اسم المناسبة</label>
                            <input id="event_name" v-model="form.event_name" type="text" class="input" />
                            <p v-if="form.errors.event_name" class="text-xs text-red-400">{{ form.errors.event_name }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="recording_date" class="text-sm font-medium text-gray-300">تاريخ التسجيل</label>
                            <input id="recording_date" v-model="form.recording_date" type="date" dir="ltr" class="input" />
                            <p v-if="form.errors.recording_date" class="text-xs text-red-400">
                                {{ form.errors.recording_date }}
                            </p>
                        </div>

                        <div class="space-y-2">
                            <label for="recording_hijri_year" class="text-sm font-medium text-gray-300">السنة الهجرية</label>
                            <input
                                id="recording_hijri_year"
                                v-model="form.recording_hijri_year"
                                type="number"
                                min="1"
                                max="1500"
                                class="input"
                            />
                            <p v-if="form.errors.recording_hijri_year" class="text-xs text-red-400">
                                {{ form.errors.recording_hijri_year }}
                            </p>
                        </div>

                        <div class="space-y-2">
                            <label for="recording_location" class="text-sm font-medium text-gray-300">مكان التسجيل</label>
                            <input id="recording_location" v-model="form.recording_location" type="text" class="input" />
                        </div>

                        <div class="space-y-2">
                            <label for="recording_city" class="text-sm font-medium text-gray-300">المدينة</label>
                            <input id="recording_city" v-model="form.recording_city" type="text" class="input" />
                        </div>

                        <div class="space-y-2">
                            <label for="recording_country" class="text-sm font-medium text-gray-300">البلد</label>
                            <input id="recording_country" v-model="form.recording_country" type="text" class="input" />
                        </div>
                    </div>
                </section>

                <section class="space-y-5">
                    <h2 class="border-b border-white/10 pb-2 text-sm font-black text-emerald-400">الملف والصيغة</h2>

                    <div class="grid gap-5 sm:grid-cols-2">
                        <div class="space-y-2">
                            <label for="duration_ms" class="text-sm font-medium text-gray-300">المدة (مللي ثانية)</label>
                            <input id="duration_ms" v-model="form.duration_ms" type="number" min="0" class="input" />
                            <p v-if="form.errors.duration_ms" class="text-xs text-red-400">{{ form.errors.duration_ms }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="resolution" class="text-sm font-medium text-gray-300">الدقة</label>
                            <input id="resolution" v-model="form.resolution" type="text" dir="ltr" class="input" placeholder="1080p" />
                            <p v-if="form.errors.resolution" class="text-xs text-red-400">{{ form.errors.resolution }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="width_pixels" class="text-sm font-medium text-gray-300">العرض (بكسل)</label>
                            <input id="width_pixels" v-model="form.width_pixels" type="number" min="0" class="input" />
                            <p v-if="form.errors.width_pixels" class="text-xs text-red-400">{{ form.errors.width_pixels }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="height_pixels" class="text-sm font-medium text-gray-300">الارتفاع (بكسل)</label>
                            <input id="height_pixels" v-model="form.height_pixels" type="number" min="0" class="input" />
                            <p v-if="form.errors.height_pixels" class="text-xs text-red-400">{{ form.errors.height_pixels }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="format" class="text-sm font-medium text-gray-300">الصيغة</label>
                            <input id="format" v-model="form.format" type="text" dir="ltr" class="input" />
                            <p v-if="form.errors.format" class="text-xs text-red-400">{{ form.errors.format }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="bitrate" class="text-sm font-medium text-gray-300">معدل البت</label>
                            <input id="bitrate" v-model="form.bitrate" type="number" min="0" class="input" />
                            <p v-if="form.errors.bitrate" class="text-xs text-red-400">{{ form.errors.bitrate }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="video_codec" class="text-sm font-medium text-gray-300">ترميز الفيديو</label>
                            <input id="video_codec" v-model="form.video_codec" type="text" dir="ltr" class="input" />
                        </div>

                        <div class="space-y-2">
                            <label for="audio_codec" class="text-sm font-medium text-gray-300">ترميز الصوت</label>
                            <input id="audio_codec" v-model="form.audio_codec" type="text" dir="ltr" class="input" />
                        </div>

                        <div class="space-y-2">
                            <label for="audio_id" class="text-sm font-medium text-gray-300">التسجيل الصوتي المرتبط</label>
                            <select id="audio_id" v-model="form.audio_id" class="input">
                                <option value="">بدون تسجيل صوتي</option>
                                <option v-for="entry in audios" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
                            </select>
                            <p v-if="form.errors.audio_id" class="text-xs text-red-400">{{ form.errors.audio_id }}</p>
                        </div>

                        <div class="space-y-2">
                            <label for="book_id" class="text-sm font-medium text-gray-300">الكتاب المرتبط</label>
                            <select id="book_id" v-model="form.book_id" class="input">
                                <option value="">بدون كتاب</option>
                                <option v-for="book in books" :key="book.id" :value="book.id">{{ book.label }}</option>
                            </select>
                            <p v-if="form.errors.book_id" class="text-xs text-red-400">{{ form.errors.book_id }}</p>
                        </div>

                        <FileUploadField
                            id="file_path"
                            v-model="form.file_path"
                            label="مسار الملف"
                            upload-label="رفع ملف الفيديو"
                            endpoint="/uploads/videos"
                            v-bind="VIDEO_UPLOAD_RULES"
                            :error="form.errors.file_path"
                            @update:busy="fileUploading = $event"
                        />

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
                            id="thumbnail_path"
                            v-model="form.thumbnail_path"
                            label="الصورة المصغرة"
                            upload-label="رفع الصورة المصغرة"
                            endpoint="/uploads/thumbnails"
                            v-bind="IMAGE_UPLOAD_RULES"
                            :error="form.errors.thumbnail_path"
                            @update:busy="thumbnailUploading = $event"
                        />

                        <div class="space-y-2">
                            <label for="base_video_id" class="text-sm font-medium text-gray-300">التسجيل الأصلي المعتمد</label>
                            <select id="base_video_id" v-model="form.base_video_id" class="input">
                                <option value="">بدون تسجيل أصلي</option>
                                <option v-for="entry in base_videos" :key="entry.id" :value="entry.id">
                                    {{ entry.label }}
                                </option>
                            </select>
                            <p v-if="form.errors.base_video_id" class="text-xs text-red-400">
                                {{ form.errors.base_video_id }}
                            </p>
                        </div>

                        <div class="space-y-2">
                            <label for="keep_priority" class="text-sm font-medium text-gray-300">أولوية البقاء</label>
                            <input
                                id="keep_priority"
                                v-model="form.keep_priority"
                                type="number"
                                min="0"
                                max="32767"
                                class="input"
                            />
                            <p v-if="form.errors.keep_priority" class="text-xs text-red-400">
                                {{ form.errors.keep_priority }}
                            </p>
                        </div>

                        <FileUploadField
                            id="animated_preview_path"
                            v-model="form.animated_preview_path"
                            label="المعاينة المتحركة"
                            upload-label="رفع المعاينة المتحركة"
                            endpoint="/uploads/thumbnails"
                            v-bind="IMAGE_UPLOAD_RULES"
                            :error="form.errors.animated_preview_path"
                            @update:busy="previewUploading = $event"
                        />

                        <div class="space-y-2 sm:col-span-2">
                            <label for="stream_url" class="text-sm font-medium text-gray-300">رابط البث الخارجي</label>
                            <input id="stream_url" v-model="form.stream_url" type="text" dir="ltr" class="input" />
                            <p v-if="form.errors.stream_url" class="text-xs text-red-400">{{ form.errors.stream_url }}</p>
                        </div>
                    </div>
                </section>

                <section class="space-y-5">
                    <h2 class="border-b border-white/10 pb-2 text-sm font-black text-emerald-400">الوصف والروابط</h2>

                    <div class="space-y-2">
                        <label for="abstract_text" class="text-sm font-medium text-gray-300">الملخص</label>
                        <textarea id="abstract_text" v-model="form.abstract_text" rows="3" class="input" />
                        <p v-if="form.errors.abstract_text" class="text-xs text-red-400">{{ form.errors.abstract_text }}</p>
                    </div>

                    <div class="space-y-2">
                        <label for="description" class="text-sm font-medium text-gray-300">الوصف</label>
                        <textarea id="description" v-model="form.description" rows="4" class="input" />
                        <p v-if="form.errors.description" class="text-xs text-red-400">{{ form.errors.description }}</p>
                    </div>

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
                        <input v-model="form.is_featured" type="checkbox" class="checkbox" />
                        مرئية مميزة
                    </label>
                    <label class="flex items-center gap-3 text-sm text-gray-300">
                        <input v-model="form.is_restricted" type="checkbox" class="checkbox" />
                        محظورة الوصول
                    </label>
                </div>

                <div class="flex items-center justify-end gap-3 pt-2">
                    <Link
                        href="/videos"
                        class="rounded-xl border border-white/10 px-6 py-3 text-xs font-black text-gray-300 transition hover:border-white/30"
                    >
                        إلغاء
                    </Link>
                    <button
                        type="submit"
                        :disabled="
                            form.processing || fileUploading || coverUploading || thumbnailUploading || previewUploading
                        "
                        class="rounded-xl bg-emerald-600 px-8 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {{ form.processing ? 'جاري الحفظ...' : 'تحديث المرئية' }}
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
import { IMAGE_UPLOAD_RULES, VIDEO_UPLOAD_RULES } from '../../composables/resourceUpload';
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

interface Video {
    id: string;
    title: string;
    subtitle: string | null;
    event_code: string | null;
    copy_symbol: string | null;
    status: string;
    is_restricted: boolean;
    content_type: string;
    speaker: string | null;
    series_id: string | null;
    base_video_id: string | null;
    keep_priority: number;
    animated_preview_path: string | null;
    file_last_modified_at?: string | null;
    folder?: string | null;
    season_number: number | null;
    episode_number: number | null;
    event_name: string | null;
    recording_date: string | null;
    recording_hijri_year: number | null;
    recording_location: string | null;
    recording_city: string | null;
    recording_country: string | null;
    duration_ms: number;
    resolution: string | null;
    width_pixels: number | null;
    height_pixels: number | null;
    format: string;
    video_codec: string | null;
    audio_codec: string | null;
    bitrate: number | null;
    stream_url: string | null;
    file_path: string | null;
    cover_path: string | null;
    thumbnail_path: string | null;
    transcription_status: string;
    audio_id: string | null;
    book_id: string | null;
    abstract_text: string | null;
    description: string | null;
    is_featured: boolean;
    authors: AuthorEntry[];
    categories: CategoryEntry[];
}

const props = defineProps<{
    video: Video;
    statuses: StatusOption[];
    transcription_statuses: StatusOption[];
    authors: SelectOption[];
    categories: SelectOption[];
    books: SelectOption[];
    series: SelectOption[];
    audios: SelectOption[];
    base_videos: SelectOption[];
}>();

const form = useForm({
    title: props.video.title,
    subtitle: props.video.subtitle ?? '',
    event_code: props.video.event_code ?? '',
    copy_symbol: props.video.copy_symbol ?? '',
    status: props.video.status,
    is_restricted: props.video.is_restricted,
    content_type: props.video.content_type,
    speaker: props.video.speaker ?? '',
    series_id: props.video.series_id ?? '',
    base_video_id: props.video.base_video_id ?? '',
    keep_priority: (props.video.keep_priority ?? 1) as string | number,
    animated_preview_path: props.video.animated_preview_path ?? '',
    season_number: (props.video.season_number ?? '') as string | number,
    episode_number: (props.video.episode_number ?? '') as string | number,
    event_name: props.video.event_name ?? '',
    recording_date: props.video.recording_date ?? '',
    recording_hijri_year: (props.video.recording_hijri_year ?? '') as string | number,
    recording_location: props.video.recording_location ?? '',
    recording_city: props.video.recording_city ?? '',
    recording_country: props.video.recording_country ?? '',
    duration_ms: props.video.duration_ms as string | number,
    resolution: props.video.resolution ?? '',
    width_pixels: (props.video.width_pixels ?? '') as string | number,
    height_pixels: (props.video.height_pixels ?? '') as string | number,
    format: props.video.format,
    video_codec: props.video.video_codec ?? '',
    audio_codec: props.video.audio_codec ?? '',
    bitrate: (props.video.bitrate ?? '') as string | number,
    stream_url: props.video.stream_url ?? '',
    file_path: props.video.file_path ?? '',
    cover_path: props.video.cover_path ?? '',
    thumbnail_path: props.video.thumbnail_path ?? '',
    transcription_status: props.video.transcription_status,
    audio_id: props.video.audio_id ?? '',
    book_id: props.video.book_id ?? '',
    abstract_text: props.video.abstract_text ?? '',
    description: props.video.description ?? '',
    is_featured: props.video.is_featured,
    author_ids: props.video.authors.map((author) => author.id),
    category_ids: props.video.categories.map((category) => category.id),
});

const toNumber = (value: string | number) => (value === '' ? null : Number(value));

const fileUploading = ref(false);
const coverUploading = ref(false);
const thumbnailUploading = ref(false);
const previewUploading = ref(false);

const submit = () =>
    form
        .transform((data) => ({
            ...data,
            season_number: toNumber(data.season_number),
            episode_number: toNumber(data.episode_number),
            recording_hijri_year: toNumber(data.recording_hijri_year),
            duration_ms: data.duration_ms === '' ? 0 : Number(data.duration_ms),
            width_pixels: toNumber(data.width_pixels),
            height_pixels: toNumber(data.height_pixels),
            bitrate: toNumber(data.bitrate),
            series_id: data.series_id || null,
            base_video_id: data.base_video_id || null,
            keep_priority: data.keep_priority === '' ? 1 : Number(data.keep_priority),
            animated_preview_path: data.animated_preview_path || null,
            audio_id: data.audio_id || null,
            book_id: data.book_id || null,
        }))
        .patch(`/videos/${props.video.id}`);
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
