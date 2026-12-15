<template>
    <AppLayout title="تفاصيل النشاط">
        <div class="mx-auto max-w-4xl space-y-6">
            <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                <Link href="/activities" class="transition hover:text-white">النشاطات</Link>
                <span>/</span>
                <span class="text-emerald-400">تفاصيل النشاط</span>
            </nav>

            <section class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                        <span class="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-sm font-black text-emerald-400">
                            {{ activity.user?.name?.slice(0, 1) ?? 'ن' }}
                        </span>
                        <div>
                            <p class="text-sm font-black text-white">{{ activity.user?.name ?? 'النظام التلقائي' }}</p>
                            <p class="text-xs text-gray-500">{{ formatDate(activity.created_at) }}</p>
                        </div>
                    </div>
                    <span class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400">
                        {{ activity.activity_type }}
                    </span>
                </div>

                <p v-if="activity.description" class="mt-6 text-lg leading-relaxed text-gray-200">
                    {{ activity.description }}
                </p>

                <dl class="mt-8 grid gap-4 text-sm sm:grid-cols-2">
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">الكيان</dt>
                        <dd class="mt-1 font-black text-white">
                            {{ entityLabel(activity.entity_type) }}
                            <span class="block font-mono text-xs font-normal text-gray-500">{{ activity.entity_id }}</span>
                        </dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">حزمة العمليات</dt>
                        <dd class="mt-1 font-mono text-xs text-white">{{ activity.batch_uuid ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">عنوان IP</dt>
                        <dd class="mt-1 font-mono text-xs text-white">{{ activity.ip_address ?? '—' }}</dd>
                    </div>
                    <div class="rounded-xl border border-white/5 bg-black/20 p-4">
                        <dt class="text-xs text-gray-500">متصفح المستخدم</dt>
                        <dd class="mt-1 truncate text-xs text-white" :title="activity.user_agent ?? undefined">
                            {{ activity.user_agent ?? '—' }}
                        </dd>
                    </div>
                </dl>
            </section>

            <section v-if="activity.changes" class="rounded-2xl border border-white/10 bg-white/5 p-8">
                <h2 class="mb-4 text-lg font-black text-white">لقطة الفوارق</h2>
                <pre class="overflow-x-auto rounded-xl bg-black/40 p-5 text-xs leading-relaxed text-emerald-300" dir="ltr">{{ prettyChanges }}</pre>
            </section>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';

import AppLayout from '../../layouts/AppLayout.vue';

interface Activity {
    id: string;
    activity_type: string;
    description: string | null;
    entity_type: string;
    entity_id: string;
    batch_uuid: string | null;
    changes: unknown;
    ip_address: string | null;
    user_agent: string | null;
    created_at: string;
    user: { name: string } | null;
}

const props = defineProps<{ activity: Activity }>();

const entityLabels: Record<string, string> = {
    book: 'كتاب',
    manuscript: 'مخطوطة',
    audio: 'صوتي',
    video: 'مرئي',
    content_node: 'عقدة محتوى',
};

const entityLabel = (value: string) => entityLabels[value] ?? value;

const formatDate = (value: string) => new Date(value).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' });

const prettyChanges = computed(() => JSON.stringify(props.activity.changes, null, 2));
</script>
