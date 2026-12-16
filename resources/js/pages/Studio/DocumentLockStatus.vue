<script setup lang="ts">
// ─── Document lock status ────────────────────────────────────────────────
// Header badge for the whole-document lease held in full view.

import { computed } from 'vue';

import { useDocumentLock } from '../../composables/documentLock';

const { status, conflict, expiresAt, errorMessage, entityType, entityId, acquire } = useDocumentLock();

const expiresLabel = computed(() => {
    if (!expiresAt.value) {
        return '';
    }

    const date = new Date(expiresAt.value);

    return Number.isNaN(date.getTime()) ? expiresAt.value : date.toLocaleTimeString('ar');
});

const conflictUser = computed(() => {
    const value = conflict.value?.locked_by;

    return typeof value === 'string' ? value : null;
});

const retry = (): void => {
    if (entityType.value && entityId.value) {
        void acquire(entityType.value, entityId.value);
    }
};
</script>

<template>
    <div v-if="status !== 'idle'" class="inline-flex items-center" dir="rtl">
        <span
            v-if="status === 'acquiring'"
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-700 bg-gray-800/80 px-2 py-1 text-[10px] text-gray-300"
        >
            جارٍ حجز قفل المستند...
        </span>

        <span
            v-else-if="status === 'locked'"
            class="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300"
            :title="expiresAt ?? undefined"
        >
            قفل المستند نشط — ينتهي {{ expiresLabel }}
        </span>

        <div
            v-else-if="status === 'conflict'"
            class="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200"
        >
            <span class="font-bold">المستند محجوز لمستخدم آخر</span>
            <span v-if="conflictUser" class="text-amber-300/80">
                المستخدم: <span class="font-mono">{{ conflictUser }}</span>
            </span>
            <button
                type="button"
                class="rounded border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 font-bold text-amber-200 transition-colors hover:bg-amber-500/20"
                @click="retry"
            >
                إعادة المحاولة
            </button>
        </div>

        <div
            v-else-if="status === 'error'"
            class="flex flex-wrap items-center gap-2 rounded-md border border-red-500/40 bg-red-500/10 px-2 py-1 text-[10px] text-red-200"
        >
            <span class="font-bold">تعذر حجز قفل المستند</span>
            <span v-if="errorMessage" class="text-red-300/80">{{ errorMessage }}</span>
            <button
                v-if="entityId"
                type="button"
                class="rounded border border-red-400/40 bg-red-500/10 px-2 py-0.5 font-bold text-red-200 transition-colors hover:bg-red-500/20"
                @click="retry"
            >
                إعادة المحاولة
            </button>
        </div>
    </div>
</template>
