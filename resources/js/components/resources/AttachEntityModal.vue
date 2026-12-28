<script setup lang="ts">
// ─── Attach content entity modal ────────────────────────────────────────────
// Attaches one visible content entity (book/manuscript/audio/video) to a fixed
// series or collection target. The POST goes to the existing
// `/series/{id}/entities` or `/collections/{id}/entities` JSON endpoint with the
// shared CSRF-aware client.

import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { getFocusableElements, inertBackgroundOf, trapFocus } from '../../composables/keyboard';
import { failureMessage, request } from '../../composables/useHttp';

type AttachEntityType = 'book' | 'manuscript' | 'audio' | 'video';
type AttachTargetType = 'series' | 'collection';

interface EntityOption {
    entity_type: AttachEntityType;
    entity_type_label: string;
    id: string;
    label: string;
}

interface AttachResponse {
    success?: boolean;
    entity_id?: string;
    series_id?: string;
    collection_id?: string;
    message?: string;
}

const props = withDefaults(
    defineProps<{
        open: boolean;
        targetType: AttachTargetType;
        targetId: string;
        targetLabel: string;
        entities: EntityOption[];
    }>(),
    {
        entities: () => [],
    },
);

const emit = defineEmits<{
    close: [];
    attached: [payload: { targetType: AttachTargetType; targetId: string; message: string }];
}>();

const TITLE_ID = 'attach-entity-title';

const ENTITY_TYPES: readonly { value: AttachEntityType; fallback: string }[] = [
    { value: 'book', fallback: 'كتاب' },
    { value: 'manuscript', fallback: 'مخطوطة' },
    { value: 'audio', fallback: 'صوتي' },
    { value: 'video', fallback: 'مرئي' },
];

const entityType = ref<AttachEntityType>('book');
const entityId = ref('');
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

const typeOptions = computed(() =>
    ENTITY_TYPES.map(({ value, fallback }) => ({
        value,
        label: props.entities.find((entity) => entity.entity_type === value)?.entity_type_label ?? fallback,
    })),
);

const availableEntities = computed(() => props.entities.filter((entity) => entity.entity_type === entityType.value));

const hasEntities = computed<boolean>(() => props.entities.length > 0);
const targetNoun = computed<string>(() => (props.targetType === 'series' ? 'السلسلة' : 'المجموعة'));

function defaultEntityType(): AttachEntityType {
    const first = ENTITY_TYPES.find((type) => props.entities.some((entity) => entity.entity_type === type.value));

    return first?.value ?? 'book';
}

function reset(): void {
    entityType.value = defaultEntityType();
    entityId.value = '';
    position.value = '';
    successMessage.value = '';
    errorMessage.value = '';
    isSubmitting.value = false;
}

watch(
    () => [props.open, props.targetType, props.targetId] as const,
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

watch(entityType, () => {
    entityId.value = '';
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

    successMessage.value = '';
    errorMessage.value = '';

    if (!hasEntities.value) {
        errorMessage.value = 'لا توجد عناصر متاحة للضم.';
        return;
    }

    if (availableEntities.value.length === 0) {
        errorMessage.value = 'لا توجد عناصر من هذا النوع.';
        return;
    }

    if (!entityId.value) {
        errorMessage.value = 'يرجى اختيار العنصر.';
        return;
    }

    const positionValue = props.targetType === 'series' ? parsedPosition() : null;
    if (positionValue === 'invalid') {
        errorMessage.value = 'ترتيب الموضع غير صالح.';
        return;
    }

    const endpoint =
        props.targetType === 'series'
            ? `/series/${props.targetId}/entities`
            : `/collections/${props.targetId}/entities`;
    const payload: Record<string, unknown> = {
        entity_type: entityType.value,
        entity_id: entityId.value,
    };
    if (positionValue !== null) payload.position = positionValue;

    isSubmitting.value = true;

    try {
        const data = await request<AttachResponse | null>(endpoint, 'POST', payload);
        const fallback =
            props.targetType === 'series'
                ? 'تمت إضافة العنصر إلى السلسلة بنجاح.'
                : 'تمت إضافة العنصر إلى المجموعة بنجاح.';
        const message = typeof data?.message === 'string' && data.message.trim() ? data.message : fallback;

        if (data?.success === false) {
            errorMessage.value = message;
            return;
        }

        successMessage.value = message;
        emit('attached', {
            targetType: props.targetType,
            targetId: props.targetId,
            message,
        });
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
        data-test="attach-entity-modal"
        @click.self="close"
    >
        <div
            class="w-full max-w-lg rounded-2xl border border-white/10 bg-[var(--cockpit-surface,#0d0d10)] p-6 shadow-2xl"
        >
            <header class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-2">
                    <span class="text-lg" aria-hidden="true">➕</span>
                    <h3 :id="TITLE_ID" class="text-base font-black text-white">إضافة عنصر إلى {{ targetNoun }}</h3>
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

            <div class="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                <p class="text-[11px] font-bold text-zinc-400">الوجهة</p>
                <p class="mt-1 truncate text-sm font-black text-emerald-300" dir="auto" :title="targetLabel">
                    {{ targetLabel }}
                </p>
            </div>

            <fieldset class="mt-5">
                <legend class="text-xs font-bold text-zinc-400">نوع العنصر</legend>
                <div class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <label
                        v-for="type in typeOptions"
                        :key="type.value"
                        class="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition"
                        :class="
                            entityType === type.value
                                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                                : 'border-white/10 bg-white/5 text-zinc-300'
                        "
                        :data-disabled="isSubmitting"
                    >
                        <input
                            v-model="entityType"
                            type="radio"
                            name="attach-entity-type"
                            :value="type.value"
                            :disabled="isSubmitting"
                            class="accent-emerald-500"
                        />
                        <span>{{ type.label }}</span>
                    </label>
                </div>
            </fieldset>

            <div class="mt-4">
                <label for="attach-entity-id" class="block text-xs font-bold text-zinc-400">العنصر</label>
                <select
                    id="attach-entity-id"
                    v-model="entityId"
                    class="mt-1.5 w-full rounded-xl border border-white/10 bg-[var(--cockpit-surface)] px-3 py-2 text-xs font-bold text-zinc-200 transition focus:border-emerald-500/40 focus-visible:ring-2 focus-visible:ring-emerald-500/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="isSubmitting || availableEntities.length === 0"
                >
                    <option value="" disabled>اختر العنصر…</option>
                    <option v-for="entity in availableEntities" :key="entity.id" :value="entity.id">
                        {{ entity.label }}
                    </option>
                </select>
                <p
                    v-if="!hasEntities || availableEntities.length === 0"
                    class="mt-1.5 text-[11px] font-bold text-amber-300"
                >
                    {{ hasEntities ? 'لا توجد عناصر من هذا النوع.' : 'لا توجد عناصر متاحة للضم.' }}
                </p>
            </div>

            <div v-if="targetType === 'series'" class="mt-4">
                <label for="attach-entity-position" class="block text-xs font-bold text-zinc-400">
                    ترتيب الموضع داخل السلسلة (اختياري)
                </label>
                <input
                    id="attach-entity-position"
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
                    إلغاء
                </button>
                <button
                    type="button"
                    class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-black text-emerald-300 transition hover:bg-emerald-500/20 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="isSubmitting || !hasEntities || availableEntities.length === 0"
                    @click="submit"
                >
                    {{ isSubmitting ? 'جارٍ الإضافة…' : 'تأكيد الإضافة' }}
                </button>
            </footer>
        </div>
    </div>
</template>
