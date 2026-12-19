<template>
    <form
        role="search"
        class="flex min-w-0 items-center gap-1.5 rounded-full border border-gray-200 bg-gray-100 px-3 py-1.5 text-gray-500 transition focus-within:border-emerald-500/50 focus-within:bg-white dark:border-white/10 dark:bg-white/5 dark:focus-within:bg-black/30"
        @submit.prevent="submit"
    >
        <svg
            class="h-3.5 w-3.5 shrink-0 text-gray-400"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            viewBox="0 0 24 24"
            aria-hidden="true"
        >
            <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
            v-model="term"
            data-test="global-search-input"
            type="search"
            aria-label="البحث الشامل"
            placeholder="بحث سريع..."
            class="w-24 min-w-0 border-none bg-transparent p-0 text-xs text-gray-900 placeholder-gray-400 outline-none focus:ring-0 sm:w-40 md:w-52 dark:text-white dark:placeholder-zinc-500"
            @keydown.enter.prevent="submit"
        />
        <button
            type="submit"
            data-test="global-search-submit"
            class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-gray-200 hover:text-gray-900 dark:hover:bg-white/10 dark:hover:text-white"
            title="تنفيذ البحث"
            aria-label="تنفيذ البحث"
        >
            <svg
                class="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                viewBox="0 0 24 24"
                aria-hidden="true"
            >
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 12H5m7 7l-7-7 7-7" />
            </svg>
        </button>
    </form>
</template>

<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { ref } from 'vue';

const term = ref('');

function submit(): void {
    const trimmed = term.value.trim();

    if (!trimmed) {
        return;
    }

    router.get('/search', { q: trimmed });
}
</script>
