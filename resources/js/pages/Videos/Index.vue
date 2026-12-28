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
                v-if="canCurate"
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
                type="submit"
                class="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black text-white transition hover:bg-emerald-500 active:scale-95"
            >
                بحث
            </button>
            <button
                type="button"
                class="rounded-xl border border-white/10 px-4 py-3 text-xs font-bold text-gray-400 transition hover:border-white/30"
                @click="reset"
            >
                إعادة تعيين
            </button>
        </form>

        <IndexTable :columns="columns" :rows="videos.data" empty="لا توجد مرئيات مطابقة.">
            <template #cell-c0="{ row }">
                {{ formatSerial(row.serial_number) }}
            </template>
            <template #cell-c1="{ row }">
                <p class="font-bold text-white">{{ row.title }}</p>
                <p class="truncate text-xs text-gray-500">{{ row.subtitle ?? row.slug }}</p>
            </template>
            <template #cell-c2="{ row }">
                {{ row.speaker ?? '—' }}
            </template>
            <template #cell-c3="{ row }">
                {{ formatDuration(row.duration_ms) }}
            </template>
            <template #cell-c4="{ row }">
                {{ row.resolution ?? '—' }}
            </template>
            <template #cell-c5="{ row }">
                <span
                    class="rounded-full border px-3 py-1 text-xs font-bold"
                    :class="statusClasses[row.status] ?? 'border-white/10 text-gray-500'"
                >
                    {{ statusLabel(row.status) }}
                </span>
            </template>
            <template #cell-c6="{ row }">
                <div class="flex items-center justify-end gap-2 text-xs font-bold">
                    <Link
                        :href="`/reader/video/${row.slug}`"
                        class="rounded-lg border border-sky-500/20 px-3 py-1.5 text-sky-400 transition hover:border-sky-500/50"
                    >
                        قراءة
                    </Link>
                    <Link
                        v-if="canAccessStudio"
                        :href="`/studio/video/${row.slug}`"
                        class="rounded-lg border border-amber-500/20 px-3 py-1.5 text-amber-400 transition hover:border-amber-500/50"
                    >
                        الاستوديو
                    </Link>
                    <Link
                        :href="`/videos/${row.id}`"
                        class="rounded-lg border border-white/10 px-3 py-1.5 text-gray-300 transition hover:border-white/30"
                    >
                        عرض
                    </Link>
                    <Link
                        v-if="canCurate"
                        :href="`/videos/${row.id}/edit`"
                        class="rounded-lg border border-emerald-500/20 px-3 py-1.5 text-emerald-400 transition hover:border-emerald-500/50"
                    >
                        تعديل
                    </Link>
                    <button
                        v-if="canSoftDelete"
                        type="button"
                        class="rounded-lg border border-red-500/20 px-3 py-1.5 text-red-400 transition hover:border-red-500/50"
                        @click="destroy(row.id)"
                    >
                        حذف
                    </button>
                </div>
            </template>
        </IndexTable>

        <IndexPagination :links="videos.links" />
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

import { confirmAction } from '../../composables/confirmDialog';
import IndexTable from '../../components/shared/IndexTable.vue';
import IndexPagination from '../../components/shared/IndexPagination.vue';
import { useResourceAuth, type IndexColumn, type Paginator } from '../../composables/resourceIndex';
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

interface PageProps {
    [key: string]: unknown;
    auth?: { user?: { can?: { access_studio?: boolean } } | null };
}

const page = usePage<PageProps>();
const canAccessStudio = computed(() => Boolean(page.props.auth?.user?.can?.access_studio));

const props = defineProps<{
    videos: Paginator<VideoRow>;
    filters: { q: string; status: string | null };
    statuses: StatusOption[];
}>();

const columns: IndexColumn[] = [
    {
        key: 'c0',
        label: 'المسلسل',
        headerClass: 'px-5 py-4',
        cellClass: 'px-5 py-4 font-mono text-xs font-bold text-gray-400',
    },
    { key: 'c1', label: 'المرئية', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c2', label: 'المتحدث', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c3', label: 'المدة', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c4', label: 'الدقة', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4 text-gray-400' },
    { key: 'c5', label: 'الحالة', headerClass: 'px-5 py-4', cellClass: 'px-5 py-4' },
    { key: 'c6', label: 'الإجراءات', headerClass: 'px-5 py-4 text-left', cellClass: 'px-5 py-4' },
];

const statusClasses: Record<string, string> = {
    draft: 'border-white/10 bg-white/5 text-gray-400',
    transcribed: 'border-sky-500/20 bg-sky-500/10 text-sky-400',
    verified: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
    revised: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
    curriculum: 'border-violet-500/20 bg-violet-500/10 text-violet-400',
    published: 'border-teal-500/20 bg-teal-500/10 text-teal-400',
};

const { canCurate, canSoftDelete } = useResourceAuth();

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
