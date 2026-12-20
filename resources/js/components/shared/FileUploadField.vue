<template>
    <div class="space-y-2">
        <label :for="id" class="text-sm font-medium text-gray-300">{{ label }}</label>

        <input
            :id="id"
            v-model="pathValue"
            type="text"
            dir="ltr"
            class="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-emerald-500/50 focus:outline-none"
        />

        <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label
                :for="`${id}_file`"
                class="inline-flex cursor-pointer items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-2.5 text-xs font-bold text-emerald-400 transition hover:border-emerald-500/50 hover:bg-emerald-500/10"
                :class="busy ? 'pointer-events-none opacity-60' : ''"
            >
                {{ uploadLabel }}
                <input
                    :id="`${id}_file`"
                    type="file"
                    class="sr-only"
                    :accept="accept"
                    :disabled="busy"
                    @change="onFileChange"
                />
            </label>
            <span v-if="selectedName" class="truncate text-xs font-bold text-gray-400" dir="auto">
                {{ selectedName }}
            </span>
        </div>

        <div v-if="previewUrl" class="flex items-center gap-3">
            <img
                :src="previewUrl"
                alt=""
                class="h-20 w-20 rounded-xl border border-white/10 object-cover"
                data-test="upload-preview"
            />
            <span class="text-xs text-gray-500">معاينة الملف المختار</span>
        </div>

        <div v-if="busy" class="space-y-1" data-test="upload-progress">
            <progress
                :value="progress"
                max="100"
                class="h-1.5 w-full overflow-hidden rounded-full bg-black/30 accent-emerald-500"
            >
                {{ progress }}%
            </progress>
            <p class="text-xs font-bold text-emerald-300">جارٍ الرفع… {{ progress }}%</p>
        </div>

        <p v-if="displayError" class="text-xs text-red-400" data-test="upload-error">{{ displayError }}</p>
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';

import { uploadResourceFile, validateResourceFile } from '../../composables/resourceUpload';

const props = withDefaults(
    defineProps<{
        id: string;
        label: string;
        modelValue: string | null | undefined;
        endpoint: string;
        accept: string;
        allowedMimeTypes: readonly string[];
        maxKilobytes: number;
        uploadLabel?: string;
        error?: string | null;
    }>(),
    {
        uploadLabel: 'اختيار ملف',
        error: null,
    },
);

const emit = defineEmits<{
    'update:modelValue': [value: string];
    'update:busy': [busy: boolean];
}>();

const selectedName = ref('');
const previewUrl = ref<string | null>(null);
const localError = ref('');
const busy = ref(false);
const progress = ref(0);

let previewObjectUrl: string | null = null;
let disposed = false;

const pathValue = computed({
    get: () => props.modelValue ?? '',
    set: (value: string) => emit('update:modelValue', value),
});

const displayError = computed(() => props.error || localError.value);

function clearPreview(): void {
    if (previewObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(previewObjectUrl);
    }

    previewObjectUrl = null;
    previewUrl.value = null;
}

async function onFileChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';

    localError.value = '';
    if (!file) return;

    const validationError = validateResourceFile(file, {
        maxKilobytes: props.maxKilobytes,
        allowedMimeTypes: props.allowedMimeTypes,
    });

    if (validationError) {
        localError.value = validationError;

        return;
    }

    clearPreview();
    selectedName.value = file.name;

    if (file.type.startsWith('image/') && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        previewObjectUrl = URL.createObjectURL(file);
        previewUrl.value = previewObjectUrl;
    }

    busy.value = true;
    progress.value = 0;

    try {
        const uploaded = await uploadResourceFile(props.endpoint, file, {
            onProgress: (percentage) => {
                progress.value = percentage;
            },
        });

        if (!disposed) emit('update:modelValue', uploaded.path);
    } catch (reason) {
        if (!disposed) {
            localError.value = reason instanceof Error ? reason.message : 'تعذر رفع الملف.';
        }
    } finally {
        if (!disposed) busy.value = false;
    }
}

watch(busy, (value) => {
    if (!disposed) emit('update:busy', value);
});

onBeforeUnmount(() => {
    disposed = true;
    clearPreview();
});
</script>
