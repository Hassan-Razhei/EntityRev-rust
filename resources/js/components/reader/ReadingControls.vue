<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue';

import { inertBackgroundOf } from '../../composables/keyboard';
import { useReaderStore } from '../../composables/readerStore';
import { useTheme } from '../../composables/readerTheme';

const props = defineProps<{ isOpen: boolean }>();
const emit = defineEmits<{ close: [] }>();

const store = useReaderStore();
const { themes, currentThemeClasses: themeClasses, setTheme } = useTheme();

const dialogRef = ref<HTMLElement | null>(null);
let previouslyFocused: HTMLElement | null = null;
let releaseInert: (() => void) | null = null;

const focusableSelector =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const getFocusable = (): HTMLElement[] =>
    Array.from(dialogRef.value?.querySelectorAll<HTMLElement>(focusableSelector) ?? []);

const focusFirst = async (): Promise<void> => {
    await nextTick();
    const items = getFocusable();
    (items[0] ?? dialogRef.value)?.focus();
};

const close = (): void => emit('close');

const handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
        event.preventDefault();
        close();

        return;
    }

    if (event.key !== 'Tab') {
        return;
    }

    const items = getFocusable();

    if (items.length === 0) {
        event.preventDefault();
        dialogRef.value?.focus();

        return;
    }

    const first = items[0];
    const last = items[items.length - 1];

    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
};

watch(
    () => props.isOpen,
    async (isOpen) => {
        if (isOpen) {
            previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            document.addEventListener('keydown', handleKeydown);
            await focusFirst();

            if (isOpen && dialogRef.value && !releaseInert) {
                releaseInert = inertBackgroundOf(dialogRef.value);
            }
        } else {
            document.removeEventListener('keydown', handleKeydown);
            releaseInert?.();
            releaseInert = null;
            previouslyFocused?.focus?.();
            previouslyFocused = null;
        }
    },
    { immediate: true },
);

onMounted(() => {
    if (props.isOpen) {
        void focusFirst();
    }
});

onUnmounted(() => {
    document.removeEventListener('keydown', handleKeydown);
    releaseInert?.();
    releaseInert = null;
});

const themeLabel = (key: string): string => (key === 'light' ? 'فاتح' : key === 'dark' ? 'داكن' : 'قديم');
</script>

<template>
    <div
        v-if="isOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
        @click.self="close"
    >
        <div
            ref="dialogRef"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reading-controls-title"
            tabindex="-1"
            :class="['w-full max-w-sm overflow-hidden rounded-2xl shadow-2xl', themeClasses.bg, themeClasses.text]"
        >
            <div class="p-6">
                <div class="mb-6 flex items-center justify-between">
                    <h3 id="reading-controls-title" class="text-lg font-bold italic">إعدادات القراءة</h3>
                    <button
                        class="rounded-full p-2 transition-colors hover:bg-black/5"
                        aria-label="إغلاق إعدادات القراءة"
                        @click="close"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            class="h-5 w-5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M6 18L18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                </div>

                <div class="mb-8">
                    <label class="mb-3 block text-xs font-black tracking-widest text-slate-400 uppercase"
                        >السمة البصرية</label
                    >
                    <div class="grid grid-cols-3 gap-3">
                        <button
                            v-for="(theme, key) in themes"
                            :key="key"
                            :class="[
                                'flex flex-col items-center gap-2 rounded-xl border-2 p-3 transition-all',
                                store.theme === key
                                    ? 'scale-105 border-blue-500 shadow-md'
                                    : 'border-transparent hover:bg-black/5',
                            ]"
                            @click="setTheme(key)"
                        >
                            <div :class="['h-8 w-8 rounded-full border border-black/10', theme.bg]" />
                            <span class="text-[10px] font-bold">{{ themeLabel(key) }}</span>
                        </button>
                    </div>
                </div>

                <div class="mb-6">
                    <div class="mb-3 flex items-center justify-between">
                        <label class="text-xs font-black tracking-widest text-slate-400 uppercase">حجم الخط</label>
                        <span class="rounded-md bg-black/5 px-2 py-1 font-mono text-xs font-bold"
                            >{{ store.fontSize }}px</span
                        >
                    </div>
                    <div class="flex items-center gap-4">
                        <button
                            class="rounded-xl bg-black/5 p-3 transition-colors hover:bg-black/10 disabled:opacity-30"
                            :disabled="store.fontSize <= 12"
                            aria-label="تصغير الخط"
                            @click="store.setFontSize(store.fontSize - 2)"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                class="h-5 w-5"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
                            </svg>
                        </button>

                        <div class="relative h-2 flex-1 overflow-hidden rounded-full bg-black/5">
                            <input
                                v-model.number="store.fontSize"
                                type="range"
                                :min="12"
                                :max="32"
                                :step="2"
                                aria-label="حجم الخط"
                                class="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                                @input="store.setFontSize(store.fontSize)"
                            />
                            <div
                                :class="[
                                    'h-full transition-all duration-300',
                                    themeClasses.accent.replace('text-', 'bg-'),
                                ]"
                                :style="{ width: `${((store.fontSize - 12) / (32 - 12)) * 100}%` }"
                            />
                        </div>

                        <button
                            class="rounded-xl bg-black/5 p-3 transition-colors hover:bg-black/10 disabled:opacity-30"
                            :disabled="store.fontSize >= 32"
                            aria-label="تكبير الخط"
                            @click="store.setFontSize(store.fontSize + 2)"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                class="h-5 w-5"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M12 4v16m8-8H4"
                                />
                            </svg>
                        </button>
                    </div>
                </div>

                <div :class="['mb-4 rounded-xl border border-dashed p-4', themeClasses.border, themeClasses.bg]">
                    <p :style="{ fontSize: `${store.fontSize}px` }" class="truncate text-center">
                        هذا مثال لنص القراءة
                    </p>
                </div>
            </div>
        </div>
    </div>
</template>
