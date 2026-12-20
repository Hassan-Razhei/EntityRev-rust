<template>
    <AppLayout title="المرئيات">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-2xl font-black text-sky-400">المرئيات</h1>
                <p class="mt-1 text-xs font-bold tracking-widest text-gray-500 uppercase">
                    إدارة التسجيلات المرئية وبياناتها الوصفية
                </p>
            </div>
            <Link
                href="/videos/create"
                class="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-500 active:scale-95"
            >
                + إضافة مرئية جديدة
            </Link>
        </div>

        <form class="mb-6 flex flex-wrap gap-3" @submit.prevent="search">
            <input
                v-model="term"
                type="search"
                placeholder="بحث في عناوين المرئيات والمتحدثين..."
                class="min-w-64 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
            />
            <select
                v-model="status"
                class="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
                @change="search"
            >
                <option value="">كل الحالات</option>
                <option v-for="option in statuses" :key="option.value" :value="option.value">
                    {{ option.label }}
                </option>
            </select>
            <button
                type="button"
                class="rounded-xl border border-white/10 px-4 py-3 text-xs font-bold text-gray-400 transition hover:border-white/30"
                @click="reset"
            >
                إعادة تعيين
            </button>
        </form>

        <div class="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            <table class="w-full text-right text-sm">
                <thead class="border-b border-white/10 bg-black/20 text-xs tracking-wider text-gray-500 uppercase">
                    <tr>
                        <th class="px-5 py-4">المسلسل</th>
                        <th class="px-5 py-4">المرئية</th>
                        <th class="px-5 py-4">المتحدث</th>
                        <th class="px-5 py-4">المدة</th>
                        <th class="px-5 py-4">الدقة</th>
                        <th class="px-5 py-4">الحالة</th>
                        <th class="px-5 py-4 text-left">الإجراءات</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-white/5">
                    <tr v-for="video in videos.data" :key="video.id" class="transition hover:bg-white/5">
                        <td class="px-5 py-4 font-mono text-xs font-bold text-gray-400">
                            {{ formatSerial(video.serial_number) }}
                        </td>
                        <td class="px-5 py-4">
                            <p class="font-bold text-white">{{ video.title }}</p>
                            <p class="truncate text-xs text-gray-500">{{ video.subtitle ?? video.slug }}</p>
                        </td>
                        <td class="px-5 py-4 text-gray-400">{{ video.speaker ?? '—' }}</td>
                        <td class="px-5 py-4 text-gray-400" dir="ltr">{{ formatDuration(video.duration_ms) }}</td>
                        <td class="px-5 py-4 text-gray-400" dir="ltr">{{ video.resolution ?? '—' }}</td>
                        <td class="px-5 py-4">
                            <span
                                class="rounded-full border px-3 py-1 text-xs font-bold"
                                :class="statusClasses[video.status] ?? 'border-white/10 text-gray-500'"
                            >
                                {{ statusLabel(video.status) }}
                            </span>
                        </td>
                        <td class="px-5 py-4">
                            <div class="flex items-center justify-end gap-2 text-xs font-bold">
                                <Link
                                    :href="`/videos/${video.id}`"
                                    class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                                >
                                    عرض
                                </Link>
                                <Link
                                    :href="`/videos/${video.id}/edit`"
                                    class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                                >
                                    تعديل
                                </Link>
                                <button
                                    type="button"
                                    class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                                    @click="destroy(video.id)"
                                >
                                    حذف
                                </button>
                            </div>
                        </td>
                    </tr>
                    <tr v-if="videos.data.length === 0">
                        <td colspan="7" class="px-5 py-12 text-center text-gray-500">لا توجد مرئيات مطابقة.</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <nav class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <template v-for="(link, index) in videos.links" :key="index">
                <Link
                    v-if="link.url"
                    :href="link.url"
                    preserve-scroll
                    class="rounded-lg border px-4 py-2 text-xs font-bold transition"
                    :class="
                        link.active
                            ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                            : 'border-white/10 text-gray-400 hover:border-white/30'
                    "
                    v-html="link.label"
                />
                <span
                    v-else
                    class="rounded-lg border border-white/5 px-4 py-2 text-xs font-bold text-gray-600"
                    v-html="link.label"
                />
            </template>
        </nav>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { ref } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import AppLayout from '../../layouts/AppLayout.vue';

interface StatusOption {
    value: string;
    label: string;
}

interface VideoRow {
    id: string;
    serial_number: number;
    title: string;
    subtitle: string | null;
    slug: string;
    speaker: string | null;
    duration_ms: number;
    resolution: string | null;
    status: string;
}

interface LinkEntry {
    url: string | null;
    label: string;
    active: boolean;
}

interface Paginator<T> {
    data: T[];
    links: LinkEntry[];
    total: number;
}

const props = defineProps<{
    videos: Paginator<VideoRow>;
    filters: { q: string; status: string | null };
    statuses: StatusOption[];
}>();

const statusClasses: Record<string, string> = {
    draft: 'border-white/10 bg-white/5 text-gray-400',
    transcribed: 'border-sky-500/20 bg-sky-500/10 text-sky-400',
    verified: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
    revised: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
    curriculum: 'border-violet-500/20 bg-violet-500/10 text-violet-400',
    published: 'border-teal-500/20 bg-teal-500/10 text-teal-400',
};

const term = ref(props.filters.q);
const status = ref(props.filters.status ?? '');

const statusLabel = (value: string) => props.statuses.find((option) => option.value === value)?.label ?? value;

const formatSerial = (value: number) => `#${String(value).padStart(5, '0')}`;

const formatDuration = (milliseconds: number) => {
    const total = Math.floor(milliseconds / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const pad = (part: number) => String(part).padStart(2, '0');
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
};

const search = () => {
    const params: Record<string, string> = {};
    if (term.value) params.q = term.value;
    if (status.value) params.status = status.value;
    router.get('/videos', params, { preserveState: true, replace: true });
};

const reset = () => {
    term.value = '';
    status.value = '';
    search();
};

const destroy = async (id: string) => {
    const confirmed = await confirmAction({
        title: 'تأكيد الحذف',
        message: 'هل تريد حذف هذه المرئية؟',
        confirmLabel: 'حذف',
        cancelLabel: 'إلغاء',
    });

    if (!confirmed) return;

    router.delete(`/videos/${id}`);
};
</script>
