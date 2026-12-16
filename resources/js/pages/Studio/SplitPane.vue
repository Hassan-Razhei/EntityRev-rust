<script setup lang="ts">
// ─── Split pane ───────────────────────────────────────────────────────────
// Draggable two-pane layout used by the manuscript studio. The split is
// RTL-aware, persisted per key and cleaned up if the pane unmounts mid-drag.

import { onMounted, onUnmounted, ref } from 'vue';

const props = withDefaults(
    defineProps<{
        initialSplit?: number;
        minSize?: number;
        persistenceKey?: string;
    }>(),
    {
        initialSplit: 50,
        minSize: 20,
        persistenceKey: 'studio-split-pane',
    },
);

const containerRef = ref<HTMLElement | null>(null);
const splitPercent = ref(props.initialSplit);
const isResizing = ref(false);

const readSavedSplit = (): number | null => {
    if (!props.persistenceKey) {
        return null;
    }

    try {
        const saved = localStorage.getItem(props.persistenceKey);

        if (!saved) {
            return null;
        }

        const value = Number.parseFloat(saved);

        if (Number.isNaN(value) || value < props.minSize || value > 100 - props.minSize) {
            return null;
        }

        return value;
    } catch {
        return null;
    }
};

onMounted(() => {
    const saved = readSavedSplit();

    if (saved !== null) {
        splitPercent.value = saved;
    }
});

const handleMouseMove = (event: MouseEvent): void => {
    if (!isResizing.value || !containerRef.value) {
        return;
    }

    const rect = containerRef.value.getBoundingClientRect();

    if (rect.width <= 0) {
        return;
    }

    const isRtl =
        getComputedStyle(containerRef.value).direction === 'rtl' ||
        document.documentElement.dir === 'rtl' ||
        getComputedStyle(document.documentElement).direction === 'rtl';

    const percent = isRtl
        ? ((rect.right - event.clientX) / rect.width) * 100
        : ((event.clientX - rect.left) / rect.width) * 100;

    splitPercent.value = Math.min(100 - props.minSize, Math.max(props.minSize, percent));
};

const stopResize = (): void => {
    isResizing.value = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    window.removeEventListener('mousemove', handleMouseMove);
    window.removeEventListener('mouseup', stopResize);
    window.removeEventListener('blur', stopResize);

    if (props.persistenceKey) {
        try {
            localStorage.setItem(props.persistenceKey, String(splitPercent.value));
        } catch {
            // Private mode or a full quota: the split still works this session.
        }
    }
};

const startResize = (): void => {
    isResizing.value = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', stopResize);
    window.addEventListener('blur', stopResize);
};

onUnmounted(() => {
    window.removeEventListener('mousemove', handleMouseMove);
    window.removeEventListener('mouseup', stopResize);
    window.removeEventListener('blur', stopResize);

    // If the pane is unmounted mid-drag, drop the global resize affordances.
    if (isResizing.value) {
        isResizing.value = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    }
});

defineExpose({ splitPercent, isResizing, startResize, stopResize });
</script>

<template>
    <div ref="containerRef" class="flex h-full w-full overflow-hidden border-t border-gray-800 bg-gray-900">
        <!-- Pane 1 (Start/Right in RTL) -->
        <div class="relative flex flex-col overflow-hidden" :style="{ width: `${splitPercent}%` }">
            <slot name="pane-1" />

            <!-- Overlay while resizing so media or iframes cannot steal the mouse -->
            <div v-if="isResizing" class="absolute inset-0 z-50 bg-transparent" />
        </div>

        <!-- Handle -->
        <div
            class="group relative z-10 flex w-1 cursor-col-resize items-center justify-center bg-gray-800 transition-colors delay-75 hover:bg-blue-500"
            @mousedown.prevent="startResize"
        >
            <div class="absolute inset-y-0 -left-2 -right-2 z-20 cursor-col-resize" />
            <div class="h-8 w-0.5 rounded-full bg-gray-600 transition-colors group-hover:bg-white" />
        </div>

        <!-- Pane 2 (End/Left in RTL) -->
        <div class="relative flex flex-1 flex-col overflow-hidden" :style="{ width: `${100 - splitPercent}%` }">
            <slot name="pane-2" />

            <div v-if="isResizing" class="absolute inset-0 z-50 bg-transparent" />
        </div>
    </div>
</template>
