<script setup lang="ts">
// ─── Attach taxonomy modal ──────────────────────────────────────────────────
// Attaches one content entity (book/manuscript/audio/video) to a real
// collection or series destination supplied by the cockpit props. The POST
// goes to the existing `/collections/{id}/entities` and
// `/series/{id}/entities` JSON endpoints with the shared CSRF-aware client.

import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import type { AttachEntityType, AttachTargetOption, AttachTargetType } from '../../composables/tableContracts';
import { getFocusableElements, inertBackgroundOf, trapFocus } from '../../composables/keyboard';
import { failureMessage, request } from '../../composables/useHttp';

interface AttachRow {
    id: string;
    title?: string;
    name?: string;
}

interface AttachResponse {
    success?: boolean;
    entity_id?: string;
    collection_id?: string;
    series_id?: string;
    message?: string;
}

const props = withDefaults(
    defineProps<{
        open: boolean;
        row: AttachRow | null;
        entityType: AttachEntityType;
        collections: AttachTargetOption[];
        series: AttachTargetOption[];
    }>(),
    {
        collections: () => [],
        series: () => [],
    },
);

const emit = defineEmits<{
    close: [];
    attached: [payload: { targetType: AttachTargetType; targetId: string; message: string }];
}>();

const TITLE_ID = 'attach-taxonomy-title';

const targetType = ref<AttachTargetType>('collection');
const targetId = ref('');
const position = ref('');
const isSubmitting = ref(false);
const successMessage = ref('');
const errorMessage = ref('');
const modalRoot = ref<HTMLElement | null>(null);
let releaseInert: (() => void) | null = null;
let previouslyFocused: HTMLElement | null = null;

function activateModal(): void {
    if (!props.open) return;

    previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    void nextTick(() => {
        if (!props.open || !modalRoot.value || releaseInert) return;

        releaseInert = inertBackgroundOf(modalRoot.value);
        (getFocusableElements(modalRoot.value)[0] ?? modalRoot.value).focus();
    });
}

function deactivateModal(): void {
    releaseInert?.();
    releaseInert = null;

    if (previouslyFocused?.isConnected) {
        previouslyFocused.focus();
    }

    previouslyFocused = null;
}

const entityLabel = computed<string>(() => {
    const row = props.row;
    if (!row) return '';

    const label = row.title ?? row.name ?? '';

    return String(label).trim() || row.id;
});

const targets = computed<AttachTargetOption[]>(() =>
    targetType.value === 'collection' ? props.collections : props.series,
);

const hasCollections = computed<boolean>(() => props.collections.length > 0);
const hasSeries = computed<boolean>(() => props.series.length > 0);

function defaultTargetType(): AttachTargetType {
    if (props.collections.length > 0) return 'collection';

    return props.series.length > 0 ? 'series' : 'collection';
}

function reset(): void {
    targetType.value = defaultTargetType();
    targetId.value = '';
    position.value = '';
    successMessage.value = '';
    errorMessage.value = '';
    isSubmitting.value = false;
}

watch(
    () => [props.open, props.row?.id] as const,
    ([open]) => {
        if (open) reset();
    },
    { immediate: true },
);

watch(
    () => props.open,
    (open) => {
        if (open) {
            activateModal();
        } else {
            deactivateModal();
        }
    },
);

watch(targetType, () => {
    targetId.value = '';
    successMessage.value = '';
    errorMessage.value = '';
});

function onPositionInput(event: Event): void {
    position.value = (event.target as HTMLInputElement).value;
}

function close(): void {
    if (isSubmitting.value) return;
    emit('close');
}

function parsedPosition(): number | null | 'invalid' {
    const raw = position.value.trim();
    if (!raw) return null;
    if (!/^\d+$/.test(raw)) return 'invalid';

    const value = Number.parseInt(raw, 10);

    return Number.isSafeInteger(value) && value >= 1 ? value : 'invalid';
}

async function submit(): Promise<void> {
    if (isSubmitting.value) return;

    const row = props.row;
    if (!row) return;

    successMessage.value = '';
    errorMessage.value = '';

    if (targets.value.length === 0) {
        errorMessage.value =
            props.collections.length === 0 && props.series.length === 0
                ? 'لا توجد وجهات متاحة لضم العنصر.'
                : 'لا توجد وجهات من هذا النوع.';
        return;
    }

    if (!targetId.value) {
        errorMessage.value = 'يرجى اختيار الوجهة.';
        return;
    }

    const positionValue = targetType.value === 'series' ? parsedPosition() : null;
    if (positionValue === 'invalid') {
        errorMessage.value = 'ترتيب الموضع غير صالح.';
        return;
    }

    const selectedType = targetType.value;
    const selectedId = targetId.value;
    const endpoint =
        selectedType === 'collection' ? `/collections/${selectedId}/entities` : `/series/${selectedId}/entities`;
    const payload: Record<string, unknown> = {
        entity_type: props.entityType,
        entity_id: row.id,
    };
    if (positionValue !== null) payload.position = positionValue;

    isSubmitting.value = true;

    try {
        const data = await request<AttachResponse | null>(endpoint, 'POST', payload);
        const message = typeof data?.message === 'string' && data.message.trim() ? data.message : 'تم ضم العنصر بنجاح.';

        if (data?.success === false) {
            errorMessage.value = message;
            return;
        }

        successMessage.value = message;
        emit('attached', { targetType: selectedType, targetId: selectedId, message });
    } catch (error) {
        errorMessage.value = failureMessage(error);
    } finally {
        isSubmitting.value = false;
    }
}

function onKeydown(event: KeyboardEvent): void {
    if (!props.open) return;

    if (event.key === 'Escape') {
        close();

        return;
    }

    trapFocus(event, modalRoot.value);
}

onMounted(() => {
    window.addEventListener('keydown', onKeydown);

    if (props.open) activateModal();
});
onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeydown);
    deactivateModal();
});
</script>

<template>
    <div
        v-if="open"
        ref="modalRoot"
        class="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="TITLE_ID"
        data-test="attach-taxonomy-modal"
        @click.self="close"
    >
        <div
            class="w-full max-w-lg rounded-2xl border border-white/10 bg-[var(--cockpit-surface,#0d0d10)] p-6 shadow-2xl"
        >
            <header class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-2">
                    <span class="text-lg" aria-hidden="true">📦</span>
                    <h3 :id="TITLE_ID" class="text-base font-black text-white">ضم إلى مجموعة أو سلسلة</h3>
                </div>
                <button
                    type="button"
                    class="rounded-md px-2 py-0.5 text-lg leading-none text-zinc-400 transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="إغلاق"
                    :disabled="isSubmitting"
                    @click="close"
                >
                    ×
                </button>
            </header>

            <div v-if="row" class="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                <p class="text-[11px] font-bold text-zinc-400">العنصر المراد ضمه</p>
                <p class="mt-1 truncate text-sm font-black text-emerald-300" dir="auto" :title="entityLabel">
                    {{ entityLabel }}
                </p>
            </div>

            <fieldset class="mt-5">
                <legend class="text-xs font-bold text-zinc-400">نوع الوجهة</legend>
                <div class="mt-2 grid grid-cols-2 gap-2">
                    <label
                        class="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition"
                        :class="
                            targetType === 'collection'
                                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                                : 'border-white/10 bg-white/5 text-zinc-300'
                        "
                        :data-disabled="!hasCollections || isSubmitting"
                    >
                        <input
                            v-model="targetType"
                            type="radio"
                            name="attach-target-type"
                            value="collection"
                            :disabled="!hasCollections || isSubmitting"
                            class="accent-emerald-500"
                        />
                        <span>مجموعة</span>
                    </label>
                    <label
                        class="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition"
                        :class="
                            targetType === 'series'
                                ? 'border-violet-500/50 bg-violet-500/10 text-violet-300'
                                : 'border-white/10 bg-white/5 text-zinc-300'
                        "
                        :data-disabled="!hasSeries || isSubmitting"
                    >
                        <input
                            v-model="targetType"
                            type="radio"
                            name="attach-target-type"
                            value="series"
                            :disabled="!hasSeries || isSubmitting"
                            class="accent-violet-500"
                        />
                        <span>سلسلة</span>
                    </label>
                </div>
            </fieldset>

            <div class="mt-4">
                <label for="attach-target-id" class="block text-xs font-bold text-zinc-400">
                    {{ targetType === 'collection' ? 'المجموعة' : 'السلسلة' }}
                </label>
                <select
                    id="attach-target-id"
                    v-model="targetId"
                    class="mt-1.5 w-full rounded-xl border border-white/10 bg-[var(--cockpit-surface)] px-3 py-2 text-xs font-bold text-zinc-200 transition focus:border-emerald-500/40 focus-visible:ring-2 focus-visible:ring-emerald-500/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="isSubmitting || targets.length === 0"
                >
                    <option value="" disabled>
                        {{ targetType === 'collection' ? 'اختر المجموعة…' : 'اختر السلسلة…' }}
                    </option>
                    <option v-for="target in targets" :key="target.id" :value="target.id">{{ target.name }}</option>
                </select>
                <p v-if="targets.length === 0" class="mt-1.5 text-[11px] font-bold text-amber-300">
                    {{
                        hasCollections || hasSeries
                            ? targetType === 'collection'
                                ? 'لا توجد مجموعات متاحة.'
                                : 'لا توجد سلاسل متاحة.'
                            : 'لا توجد وجهات متاحة لضم العنصر.'
                    }}
                </p>
            </div>

            <div v-if="targetType === 'series'" class="mt-4">
                <label for="attach-position" class="block text-xs font-bold text-zinc-400">
                    ترتيب الموضع داخل السلسلة (اختياري)
                </label>
                <input
                    id="attach-position"
                    :value="position"
                    type="number"
                    min="1"
                    inputmode="numeric"
                    placeholder="غير محسوم — اتركه فارغاً"
                    class="mt-1.5 w-full rounded-xl border border-white/10 bg-[var(--cockpit-surface)] px-3 py-2 text-xs font-bold text-zinc-200 transition placeholder:text-zinc-600 focus:border-emerald-500/40 focus-visible:ring-2 focus-visible:ring-emerald-500/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="isSubmitting"
                    @input="onPositionInput"
                />
            </div>

            <p
                v-if="successMessage"
                role="status"
                class="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-center text-xs font-bold text-emerald-300"
            >
                ✓ {{ successMessage }}
            </p>
            <p
                v-if="errorMessage"
                role="alert"
                class="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-center text-xs font-bold text-red-300"
            >
                ⚠ {{ errorMessage }}
            </p>

            <footer class="mt-6 flex items-center justify-end gap-2">
                <button
                    type="button"
                    class="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-zinc-300 transition hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="isSubmitting"
                    @click="close"
                >
                    إغلاق
                </button>
                <button
                    type="button"
                    class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-black text-emerald-300 transition hover:bg-emerald-500/20 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="isSubmitting || targets.length === 0"
                    @click="submit"
                >
                    {{ isSubmitting ? 'جارٍ الضم…' : 'تأكيد الضم' }}
                </button>
            </footer>
        </div>
    </div>
</template>
