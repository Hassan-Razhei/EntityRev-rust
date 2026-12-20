// ─── Reader theme ─────────────────────────────────────────────────────────
// The class sets of the reader's three themes, keyed by the theme name that
// the reader store persists.

import { computed, getCurrentScope, onScopeDispose, watch } from 'vue';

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

export const READER_THEME_CLASSES = ['theme-light', 'theme-dark', 'theme-sepia'] as const;

let activeConsumers = 0;
let stopThemeWatcher: (() => void) | null = null;
let previousThemeClasses: string[] = [];

function applyRootTheme(theme: string): void {
    if (typeof document === 'undefined') {
        return;
    }

    const root = document.documentElement;
    root.classList.remove(...READER_THEME_CLASSES);
    root.classList.add(`theme-${theme || 'light'}`);
}

function startRootThemeWatcher(store: ReturnType<typeof useReaderStore>): void {
    if (stopThemeWatcher || typeof document === 'undefined') {
        return;
    }

    previousThemeClasses = READER_THEME_CLASSES.filter((className) =>
        document.documentElement.classList.contains(className),
    );

    stopThemeWatcher = watch(
        () => store.theme,
        (theme) => applyRootTheme(theme),
        { immediate: true },
    );
}

function stopRootThemeWatcherIfUnused(): void {
    if (activeConsumers > 0 || !stopThemeWatcher) {
        return;
    }

    stopThemeWatcher();
    stopThemeWatcher = null;

    if (typeof document !== 'undefined') {
        const root = document.documentElement;
        root.classList.remove(...READER_THEME_CLASSES);
        previousThemeClasses.forEach((className) => root.classList.add(className));
    }

    previousThemeClasses = [];
}

export function useTheme() {
    const store = useReaderStore();
    const currentThemeClasses = computed(() => themes[store.theme] ?? themes.light);

    if (getCurrentScope()) {
        activeConsumers += 1;
        startRootThemeWatcher(store);
        onScopeDispose(() => {
            activeConsumers = Math.max(0, activeConsumers - 1);
            stopRootThemeWatcherIfUnused();
        });
    } else {
        watch(
            () => store.theme,
            (theme) => applyRootTheme(theme),
            { immediate: true },
        );
    }

    return {
        themes,
        currentThemeClasses,
        setTheme: store.setTheme,
    };
}
