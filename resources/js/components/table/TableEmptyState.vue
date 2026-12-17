<script setup lang="ts">
withDefaults(
    defineProps<{
        title: string;
        description?: string;
    }>(),
    {
        description: '',
    },
);
</script>

<template>
    <div class="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-16 text-center">
        <span
            class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-zinc-500"
            aria-hidden="true"
        >
            <svg
                class="h-5 w-5"
                fill="none"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="1.8"
                viewBox="0 0 24 24"
            >
                <path d="M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2zM3 7l9 6 9-6" />
            </svg>
        </span>

        <p class="mt-3 text-lg font-black text-zinc-300">{{ title }}</p>
        <p v-if="description" class="mt-1 text-xs text-zinc-500">{{ description }}</p>

        <div v-if="$slots.actions" class="mt-5 flex flex-wrap items-center justify-center gap-2">
            <slot name="actions" />
        </div>
    </div>
</template>
