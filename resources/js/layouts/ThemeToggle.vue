<template>
    <button
        type="button"
        data-test="theme-toggle"
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-gray-100 text-gray-500 transition hover:bg-gray-200 hover:text-gray-900 dark:border-white/10 dark:bg-white/5 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
        :title="isDark ? 'التبديل إلى المظهر الفاتح' : 'التبديل إلى المظهر الداكن'"
        :aria-label="isDark ? 'التبديل إلى المظهر الفاتح' : 'التبديل إلى المظهر الداكن'"
        :aria-pressed="isDark"
        @click="toggleTheme"
    >
        <svg
            v-if="isDark"
            class="h-5 w-5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            viewBox="0 0 24 24"
            aria-hidden="true"
        >
            <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
            />
        </svg>
        <svg
            v-else
            class="h-5 w-5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            viewBox="0 0 24 24"
            aria-hidden="true"
        >
            <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
            />
        </svg>
    </button>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';

const THEME_STORAGE_KEY = 'theme';

const isDark = ref(false);

function preferredTheme(): 'dark' | 'light' {
    if (typeof localStorage === 'undefined') {
        return 'light';
    }

    const stored = localStorage.getItem(THEME_STORAGE_KEY);

    if (stored === 'dark' || stored === 'light') {
        return stored;
    }

    if (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
        return 'dark';
    }

    return 'light';
}

function applyTheme(dark: boolean): void {
    if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', dark);
    }
}

function persistTheme(dark: boolean): void {
    if (typeof localStorage !== 'undefined') {
        localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
    }
}

function toggleTheme(): void {
    isDark.value = !isDark.value;
    applyTheme(isDark.value);
    persistTheme(isDark.value);
}

onMounted(() => {
    isDark.value = preferredTheme() === 'dark';
    applyTheme(isDark.value);
});
</script>
