<template>
    <AppLayout :title="video.title">
        <div class="mx-auto max-w-4xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Link href="/videos" class="transition hover:text-white">المرئيات</Link>
                    <span>/</span>
                    <span class="text-sky-400">{{ video.title }}</span>
                </nav>

                <div class="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <Link
                        :href="`/reader/video/${video.slug}`"
                        class="rounded-xl border border-sky-500/20 px-5 py-2.5 text-sky-400 transition hover:border-sky-500/50"
                    >
                        قراءة
                    </Link>
                    <Link
                        v-if="canAccessStudio"
                        :href="`/studio/video/${video.slug}`"
                        class="rounded-xl border border-amber-500/20 px-5 py-2.5 text-amber-400 transition hover:border-amber-500/50"
                    >
                        تحرير في الأستوديو
                    </Link>
                    <Link
                        v-if="canCurate"
                        :href="`/videos/${video.id}/edit`"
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
                        class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-sky-500/20 bg-sky-500/10 text-2xl font-black text-sky-400"
                    >
                        {{ video.title.slice(0, 1) }}
                    </span>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-3">
                            <h1 class="text-3xl font-black text-white">{{ video.title }}</h1>
                            <span
                                class="rounded-full border px-3 py-1 text-xs font-bold"
                                :class="statusClasses[video.status] ?? 'border-white/10 text-gray-500'"
                            >
                                {{ statusLabels[video.status] ?? video.status }}
                            </span>
                            <span
                                v-if="video.is_featured"
                                class="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-400"
                            >
                                مميزة
                            </span>
                            <span
                                v-if="video.is_restricted"
                                class="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-400"
                            >
                                محظورة
                            </span>
                        </div>
                        <p class="mt-1 text-sm text-gray-500">
                            {{ video.subtitle ?? 'بدون عنوان فرعي' }} · {{ video.slug }}
                        </p>
                        <p class="mt-2 text-sm text-gray-400">
                            المتحدث: <span class="font-bold text-gray-300">{{ video.speaker ?? '—' }}</span>
                        </p>

                        <div class="mt-6">
                            <MediaPlayer
                                v-if="hasPlayer"
                                :src="source.src"
                                :poster="posterUrl"
                                :title="video.title"
                                :subtitle="video.subtitle"
                                :copy-symbol="video.copy_symbol"
                                :event-recordings="event_recordings"
                                :recording-id="video.id"
                                :autoplay="autoplay"
                                @select-recording="selectRecording"
                                type="video"
                                embedded
                                :can-manage-segments="false"
                                :duration-hint="video.duration_ms > 0 ? video.duration_ms / 1000 : null"
                                :format-label="video.format"
                            />
                            <p
                                v-else
                                class="rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-gray-500"
                            >
                                لا يوجد ملف مرئي مرتبط بهذه المرئية.
                            </p>
                        </div>

                        <div v-if="video.authors.length" class="mt-4 flex flex-wrap gap-2 text-xs font-bold">
                            <Link
                                v-for="author in video.authors"
                                :key="author.id"
                                :href="`/authors/${author.id}`"
                                class="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1 text-emerald-400 transition hover:border-emerald-500/50"
                            >
                                {{ author.full_name }}
                            </Link>
                        </div>
                        <div v-if="video.categories.length" class="mt-2 flex flex-wrap gap-2 text-xs font-bold">
                            <Link
                                v-for="category in video.categories"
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
                        <dd class="mt-1 font-black text-white">{{ formatSerial(video.serial_number) }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المدة</dt>
                        <dd class="mt-1 font-black text-white" dir="ltr">{{ formatDuration(video.duration_ms) }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الدقة</dt>
                        <dd class="mt-1 font-black text-white" dir="ltr">{{ video.resolution ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المشاهدات / مرات التشغيل</dt>
                        <dd class="mt-1 font-black text-white">{{ video.views_count }} / {{ video.plays_count }}</dd>
                    </div>
                </dl>
            </section>

            <section class="grid gap-6 sm:grid-cols-2">
                <div class="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-4 text-lg font-black text-white">الملف التقني</h2>
                    <dl class="space-y-3 text-sm">
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الصيغة</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ video.format }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الأبعاد</dt>
                            <dd class="font-bold text-white" dir="ltr">
                                {{
                                    video.width_pixels && video.height_pixels
                                        ? `${video.width_pixels}x${video.height_pixels}`
                                        : '—'
                                }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">ترميز الفيديو / الصوت</dt>
                            <dd class="font-bold text-white" dir="ltr">
                                {{ [video.video_codec, video.audio_codec].filter(Boolean).join(' / ') || '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">معدل البت</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ video.bitrate ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">حالة التفريغ</dt>
                            <dd class="font-bold text-white">
                                {{ transcriptionLabels[video.transcription_status] ?? video.transcription_status }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">مسار الملف</dt>
                            <dd class="min-w-0 max-w-[60%] truncate font-bold text-white" dir="ltr">
                                {{ video.file_path ?? '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">التسجيل الأصلي</dt>
                            <dd class="min-w-0 max-w-[60%] truncate font-bold text-white">
                                <Link
                                    v-if="video.base_video"
                                    :href="`/videos/${video.base_video.id}`"
                                    class="text-emerald-400 transition hover:text-emerald-300"
                                >
                                    {{ video.base_video.title }}
                                </Link>
                                <span v-else>—</span>
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">أولوية البقاء</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ video.keep_priority ?? 1 }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">المعاينة المتحركة</dt>
                            <dd class="min-w-0 max-w-[60%] truncate font-bold text-white" dir="ltr">
                                {{ video.animated_preview_path ?? '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">المجلد المصدر</dt>
                            <dd class="min-w-0 max-w-[60%] truncate font-bold text-white" dir="ltr">
                                {{ video.folder ?? '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">آخر تعديل للملف</dt>
                            <dd class="font-bold text-white" dir="ltr">{{ video.file_last_modified_at ?? '—' }}</dd>
                        </div>
                    </dl>
                </div>

                <div class="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-6">
                    <h2 class="mb-4 text-lg font-black text-white">التسجيل والسياق</h2>
                    <dl class="space-y-3 text-sm">
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">رمز التسجيل</dt>
                            <dd class="font-bold text-white" dir="auto">{{ video.copy_symbol ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">تاريخ التسجيل</dt>
                            <dd class="font-bold text-white">{{ video.recording_date ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">السنة الهجرية</dt>
                            <dd class="font-bold text-white">{{ video.recording_hijri_year ?? '—' }}</dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">المكان</dt>
                            <dd class="min-w-0 max-w-[60%] truncate font-bold text-white">
                                {{ video.recording_location ?? '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">المدينة / البلد</dt>
                            <dd class="font-bold text-white">
                                {{ [video.recording_city, video.recording_country].filter(Boolean).join('، ') || '—' }}
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                            <dt class="text-gray-500">الكتاب / السلسلة / الصوت</dt>
                            <dd class="min-w-0 max-w-[60%] truncate font-bold text-white">
                                {{
                                    [video.book?.title, video.series?.title, video.audio?.title]
                                        .filter(Boolean)
                                        .join('، ') || '—'
                                }}
                            </dd>
                        </div>
                    </dl>
                </div>
            </section>

            <section v-if="video.abstract_text" class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-3 text-lg font-black text-white">الملخص</h2>
                <p class="leading-relaxed text-gray-300">{{ video.abstract_text }}</p>
            </section>

            <section v-if="video.description" class="rounded-2xl border border-white/10 bg-white/5 p-6">
                <h2 class="mb-3 text-lg font-black text-white">الوصف</h2>
                <p class="leading-relaxed text-gray-300">{{ video.description }}</p>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';

import MediaPlayer from '../../components/player/MediaPlayer.vue';
import { confirmAction } from '../../composables/confirmDialog';
import { useResourceAuth } from '../../composables/resourceIndex';
import { consumeMediaAutoplay, scheduleMediaAutoplay } from '../../composables/mediaAutoplay';
import type { EventRecordingData, RecordingSelection } from '../../composables/mediaContracts';
import { buildPlayerSource, mediaImageUrl } from '../../composables/playerSource';
import AppLayout from '../../layouts/AppLayout.vue';

interface Video {
    id: string;
    serial_number: number;
    title: string;
    subtitle: string | null;
    copy_symbol: string | null;
    slug: string;
    status: string;
    is_restricted: boolean;
    is_featured: boolean;
    speaker: string | null;
    duration_ms: number;
    resolution: string | null;
    width_pixels: number | null;
    height_pixels: number | null;
    format: string;
    video_codec: string | null;
    audio_codec: string | null;
    bitrate: number | null;
    recording_date: string | null;
    recording_hijri_year: number | null;
    recording_location: string | null;
    recording_city: string | null;
    recording_country: string | null;
    file_path: string | null;
    cover_path: string | null;
    thumbnail_path: string | null;
    stream_url: string | null;
    transcription_status: string;
    abstract_text: string | null;
    description: string | null;
    views_count: number;
    plays_count: number;
    authors: { id: string; full_name: string }[];
    categories: { id: string; name: string }[];
    book: { id: string; title: string } | null;
    series: { id: string; title: string } | null;
    audio: { id: string; title: string } | null;
    base_video: { id: string; title: string } | null;
    keep_priority?: number;
    animated_preview_path?: string | null;
    folder?: string | null;
    file_last_modified_at?: string | null;
}

const props = withDefaults(defineProps<{ video: Video; event_recordings?: EventRecordingData[] }>(), {
    event_recordings: () => [],
});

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
    published: 'منشور',
};

const statusClasses: Record<string, string> = {
    draft: 'border-white/10 bg-white/5 text-gray-400',
    transcribed: 'border-sky-500/20 bg-sky-500/10 text-sky-400',
    verified: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
    revised: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
    curriculum: 'border-violet-500/20 bg-violet-500/10 text-violet-400',
    published: 'border-teal-500/20 bg-teal-500/10 text-teal-400',
};

const transcriptionLabels: Record<string, string> = {
    not_started: 'لم يبدأ',
    in_progress: 'قيد التفريغ',
    reviewed: 'مراجع',
    final: 'نهائي',
};

const source = computed(() =>
    buildPlayerSource({
        media: { stream_url: props.video.stream_url, file_path: props.video.file_path },
        type: 'video',
    }),
);

const posterUrl = computed(() => mediaImageUrl(props.video.cover_path) ?? mediaImageUrl(props.video.thumbnail_path));
const autoplay = ref(consumeMediaAutoplay(props.video.id));
watch(
    () => props.video.id,
    (id) => {
        autoplay.value = consumeMediaAutoplay(id);
    },
);

const selectRecording = (recording: RecordingSelection): void => {
    if (recording.id === props.video.id) {
        return;
    }

    scheduleMediaAutoplay(recording.id);
    router.visit(`/videos/${encodeURIComponent(recording.id)}`);
};

const hasPlayer = computed(() =>
    Boolean(
        source.value.src ||
        props.event_recordings.some((recording) => recording.stream_url || recording.file_path) ||
        props.event_recordings.filter((recording) => recording.copy_symbol?.trim()).length > 1,
    ),
);

const formatSerial = (value: number) => `#${String(value).padStart(5, '0')}`;

const formatDuration = (milliseconds: number) => {
    const total = Math.floor(milliseconds / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const pad = (part: number) => String(part).padStart(2, '0');
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
};

const destroy = async () => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: `هل تريد حذف المرئية «${props.video.title}»؟`,
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/videos/${props.video.id}`);
};
</script>
