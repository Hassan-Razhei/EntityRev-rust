<script setup lang="ts">
// ─── Footnote modal shell ────────────────────────────────────────────────
// Reusable overlay used by the footnote editor. The reference modal was a
// deprecated standalone form; this shell keeps its role (type, content and
// footer actions) while the rich editor owns the content.

import { onBeforeUnmount, onMounted } from 'vue';

withDefaults(
    defineProps<{
        open?: boolean;
        title?: string;
        maxWidth?: string;
    }>(),
    {
        open: false,
        title: '',
        maxWidth: 'max-w-lg',
    },
);

const emit = defineEmits<{ close: [] }>();

const onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
        emit('close');
    }
};

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
    <Teleport to="body">
        <div
            v-if="open"
            class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            dir="rtl"
            role="dialog"
            aria-modal="true"
            :aria-label="title || undefined"
            @click.self="emit('close')"
        >
            <div
                class="flex max-h-[80vh] w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#1b1b1b] text-gray-200 shadow-2xl"
                :class="maxWidth"
            >
                <header class="flex items-center justify-between border-b border-white/10 bg-black/20 px-4 py-3">
                    <h3 class="text-sm font-bold text-white">{{ title }}</h3>
                    <button
                        type="button"
                        class="rounded-md px-2 py-0.5 text-gray-400 transition hover:bg-white/10 hover:text-white"
                        aria-label="إغلاق"
                        @click="emit('close')"
                    >
                        ✕
                    </button>
                </header>

                <div class="min-h-0 flex-1 overflow-y-auto p-4">
                    <slot />
                </div>

                <footer
                    v-if="$slots.footer"
                    class="flex justify-end gap-2 border-t border-white/10 bg-black/20 px-4 py-3"
                >
                    <slot name="footer" />
                </footer>
            </div>
        </div>
    </Teleport>
</template>
