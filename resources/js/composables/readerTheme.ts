// ─── Reader theme ─────────────────────────────────────────────────────────
// The class sets of the reader's three themes, keyed by the theme name that
// the reader store persists.

import { computed } from 'vue';

import { useReaderStore } from './readerStore';

export interface ReaderThemeClasses {
    bg: string;
    text: string;
    accent: string;
    border: string;
    button: string;
    sidebar: string;
}

const themes: Record<string, ReaderThemeClasses> = {
    light: {
        bg: 'bg-white',
        text: 'text-gray-900',
        accent: 'text-blue-600',
        border: 'border-gray-200',
        button: 'bg-gray-100 hover:bg-gray-200 text-gray-700',
        sidebar: 'bg-gray-50',
    },
    dark: {
        bg: 'bg-gray-900',
        text: 'text-gray-100',
        accent: 'text-blue-400',
        border: 'border-gray-800',
        button: 'bg-gray-800 hover:bg-gray-700 text-gray-300',
        sidebar: 'bg-gray-950',
    },
    sepia: {
        bg: 'bg-[#f4ecd8]',
        text: 'text-[#5b4636]',
        accent: 'text-[#8c6239]',
        border: 'border-[#e4dcc8]',
        button: 'bg-[#e9e0c9] hover:bg-[#dfd7bf] text-[#6b5646]',
        sidebar: 'bg-[#ebe3cf]',
    },
};

export function useTheme() {
    const store = useReaderStore();
    const currentThemeClasses = computed(() => themes[store.theme] ?? themes.light);

    return {
        themes,
        currentThemeClasses,
        setTheme: store.setTheme,
    };
}
