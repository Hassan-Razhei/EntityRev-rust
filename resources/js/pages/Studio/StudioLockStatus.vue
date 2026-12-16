<script setup lang="ts">
// ─── Studio lock status ──────────────────────────────────────────────────
// Header badge for the node lock held by the current editor.

import { computed } from 'vue';

import { useStudioLock } from '../../composables/studioLock';

const { status, conflict, expiresAt, errorMessage, nodeId, acquire } = useStudioLock();

const formatDateTime = (value: string | null | undefined, withDate = false): string => {
    if (!value) {
        return '';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    const options: Intl.DateTimeFormatOptions = withDate
        ? { dateStyle: 'short', timeStyle: 'medium' }
        : { timeStyle: 'medium' };

    return new Intl.DateTimeFormat('ar', options).format(date);
};

const lockExpiresLabel = computed(() => formatDateTime(expiresAt.value));
const conflictExpiresLabel = computed(() => formatDateTime(conflict.value?.expires_at, true));

const retryAcquire = (): void => {
    if (nodeId.value) {
        void acquire(nodeId.value);
    }
};
</script>

<template>
    <div v-if="status !== 'idle'" class="inline-flex items-center" dir="rtl">
        <span
            v-if="status === 'acquiring'"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-700 bg-gray-800/80 px-2 py-1 text-[10px] text-gray-300"
        >
            <span class="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400"></span>
            جارٍ حجز القفل...
        </span>

        <span
            v-else-if="status === 'locked'"
            class="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300"
            :title="expiresAt ?? undefined"
        >
            <span class="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400"></span>
            القفل نشط — ينتهي {{ lockExpiresLabel }}
        </span>

        <div
            v-else-if="status === 'conflict'"
            class="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200"
        >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-3.5 w-3.5 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
            >
                <path
                    d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
                ></path>
                <line x1="12" y1="9" x2="12" y2="13"></line>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>

            <span class="font-bold">القفل محجوز لمستخدم آخر</span>

            <span v-if="conflict?.locked_by" class="text-amber-300/80">
                المستخدم: <span class="font-mono">{{ conflict.locked_by }}</span>
            </span>

            <span v-if="conflictExpiresLabel" class="text-amber-300/80"> ينتهي: {{ conflictExpiresLabel }} </span>

            <button
                type="button"
                class="rounded border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 font-bold text-amber-200 transition-colors hover:bg-amber-500/20"
                @click="retryAcquire"
            >
                إعادة المحاولة
            </button>
        </div>

        <div
            v-else-if="status === 'error'"
            class="flex flex-wrap items-center gap-2 rounded-md border border-red-500/40 bg-red-500/10 px-2 py-1 text-[10px] text-red-200"
        >
            <span class="font-bold">تعذر حجز القفل</span>

            <span v-if="errorMessage" class="text-red-300/80">{{ errorMessage }}</span>

            <button
                v-if="nodeId"
                type="button"
                class="rounded border border-red-400/40 bg-red-500/10 px-2 py-0.5 font-bold text-red-200 transition-colors hover:bg-red-500/20"
                @click="retryAcquire"
            >
                إعادة المحاولة
            </button>
        </div>
    </div>
</template>
