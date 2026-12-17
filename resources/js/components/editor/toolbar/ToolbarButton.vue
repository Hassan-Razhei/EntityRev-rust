<script setup lang="ts">
// ─── Toolbar button ───────────────────────────────────────────────────────
// Shared shell for every toolbar control. The mousedown guard is deliberate:
// the command runs on click, but the ProseMirror selection must survive the
// press, so the editor never loses focus to the button.

withDefaults(
    defineProps<{
        active?: boolean;
        disabled?: boolean;
        title?: string;
        red?: boolean;
    }>(),
    {
        active: false,
        disabled: false,
        title: '',
        red: false,
    },
);

defineEmits<{ click: [] }>();
</script>

<template>
    <button
        type="button"
        :disabled="disabled"
        :title="title || undefined"
        :aria-label="title || undefined"
        class="flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border px-1.5 text-xs font-bold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
        :class="[
            active
                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                : red
                  ? 'border-transparent text-gray-300 hover:bg-red-500/10 hover:text-red-400'
                  : 'border-transparent text-gray-300 hover:bg-white/10 hover:text-white',
            disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer',
        ]"
        @click="$emit('click')"
        @mousedown.prevent
    >
        <slot />
    </button>
</template>
