<template>
    <AppLayout title="تفاصيل الحذف">
        <div class="mx-auto max-w-4xl space-y-6">
            <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                <Link href="/deletions" class="transition hover:text-white">سلة المحذوفات</Link>
                <span>/</span>
                <span class="text-emerald-400">تفاصيل الحذف</span>
            </nav>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 class="text-2xl font-black text-white">{{ entityLabel(deletion.entity_type) }}</h1>
                        <p class="mt-1 font-mono text-xs text-gray-500">{{ deletion.entity_id }}</p>
                    </div>
                    <span class="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-400">
                        محذوف
                    </span>
                </div>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-3">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">المنفّذ</dt>
                        <dd class="mt-1 font-black text-white">{{ deletion.user?.name ?? 'النظام التلقائي' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">تاريخ الحذف</dt>
                        <dd class="mt-1 font-black text-white">{{ formatDate(deletion.deleted_at) }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">السبب</dt>
                        <dd class="mt-1 font-black text-white">{{ deletion.reason ?? '—' }}</dd>
                    </div>
                </dl>
            </section>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <h2 class="mb-4 text-lg font-black text-white">وثيقة الكيان وقت الحذف</h2>
                <pre class="max-h-[32rem] overflow-auto rounded-xl bg-black/40 p-5 text-xs leading-relaxed text-emerald-300" dir="ltr">{{ prettySnapshot }}</pre>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';

import AppLayout from '../../layouts/AppLayout.vue';

interface Deletion {
    id: string;
    entity_type: string;
    entity_id: string;
    reason: string | null;
    snapshot_data: unknown;
    deleted_at: string;
    user: { name: string } | null;
}

const props = defineProps<{ deletion: Deletion }>();

const entityLabels: Record<string, string> = {
    book: 'كتاب',
    manuscript: 'مخطوطة',
    audio: 'صوتي',
    video: 'مرئي',
    content_node: 'عقدة محتوى',
};

const entityLabel = (value: string) => entityLabels[value] ?? value;

const formatDate = (value: string) => new Date(value).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });

const prettySnapshot = computed(() => JSON.stringify(props.deletion.snapshot_data, null, 2));
</script>
