<script setup lang="ts">
// ─── Resize handles ──────────────────────────────────────────────────────
// Corner and edge handles for the floating player window.

defineEmits<{ 'start-resize': [event: PointerEvent, direction: string] }>();
</script>

<template>
    <div class="resize-handles-layer">
        <div
            class="resize-handle absolute right-0 bottom-0 z-50 flex h-4 w-4 cursor-se-resize items-end justify-end p-[2px]"
            @pointerdown.stop.prevent="(event) => $emit('start-resize', event, 'se')"
        >
            <div
                class="h-2 w-2 border-r-2 border-b-2 border-gray-500 opacity-50 transition-opacity hover:border-white"
            ></div>
        </div>
        <div
            class="resize-handle-e absolute top-0 right-0 bottom-4 z-40 w-1 cursor-e-resize transition-colors hover:bg-yellow-500/50"
            @pointerdown.stop.prevent="(event) => $emit('start-resize', event, 'e')"
        ></div>
        <div
            class="resize-handle-s absolute right-4 bottom-0 left-0 z-40 h-1 cursor-s-resize transition-colors hover:bg-yellow-500/50"
            @pointerdown.stop.prevent="(event) => $emit('start-resize', event, 's')"
        ></div>
    </div>
</template>
