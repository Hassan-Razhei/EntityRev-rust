// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { effectScope, nextTick } from 'vue';

vi.mock('@inertiajs/vue3', () => ({
    router: {
        visit: vi.fn(),
        reload: vi.fn(),
    },
}));

const loadReaderTheme = async () => {
    const theme = await import('../readerTheme');
    const { useReaderStore } = await import('../readerStore');

    return { ...theme, store: useReaderStore() };
};

beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    vi.resetModules();
});

afterEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    vi.restoreAllMocks();
});

describe('useTheme', () => {
    it('exposes the class sets for light, dark and sepia themes and persists changes', async () => {
        const { useTheme, store } = await loadReaderTheme();
        const scope = effectScope();
        let theme!: ReturnType<typeof useTheme>;

        scope.run(() => {
            theme = useTheme();
        });

        expect(theme.currentThemeClasses.value).toMatchObject({
            bg: 'bg-white',
            text: 'text-gray-900',
            accent: 'text-blue-600',
            border: 'border-gray-200',
            sidebar: 'bg-gray-50',
        });

        theme.setTheme('dark');
        await nextTick();

        expect(store.theme).toBe('dark');
        expect(localStorage.getItem('reader_theme')).toBe('dark');
        expect(theme.currentThemeClasses.value).toMatchObject({
            bg: 'bg-gray-900',
            text: 'text-gray-100',
            accent: 'text-blue-400',
            border: 'border-gray-800',
            sidebar: 'bg-gray-950',
        });
        expect(document.documentElement.classList.contains('theme-dark')).toBe(true);

        theme.setTheme('sepia');
        await nextTick();

        expect(theme.currentThemeClasses.value).toMatchObject({
            bg: 'bg-[#f4ecd8]',
            text: 'text-[#5b4636]',
            accent: 'text-[#8c6239]',
            border: 'border-[#e4dcc8]',
            sidebar: 'bg-[#ebe3cf]',
        });
        expect(document.documentElement.classList.contains('theme-sepia')).toBe(true);

        scope.stop();
        expect(document.documentElement.classList.contains('theme-sepia')).toBe(false);
    });

    it('reads the persisted theme and falls back to light for unknown values', async () => {
        localStorage.setItem('reader_theme', 'sepia');

        const first = await loadReaderTheme();

        expect(first.store.theme).toBe('sepia');

        const scope = effectScope();
        let theme!: ReturnType<typeof first.useTheme>;

        scope.run(() => {
            theme = first.useTheme();
        });

        expect(theme.currentThemeClasses.value.bg).toBe('bg-[#f4ecd8]');
        expect(document.documentElement.classList.contains('theme-sepia')).toBe(true);

        first.store.theme = 'unknown';
        await nextTick();
        expect(theme.currentThemeClasses.value.bg).toBe('bg-white');
        expect(document.documentElement.classList.contains('theme-unknown')).toBe(true);

        scope.stop();
    });

    it('preserves unrelated root classes and restores the previous theme classes', async () => {
        document.documentElement.className = 'app-root theme-sepia';

        const { useTheme } = await loadReaderTheme();
        const scope = effectScope();
        let theme!: ReturnType<typeof useTheme>;

        scope.run(() => {
            theme = useTheme();
        });

        expect(document.documentElement.classList.contains('app-root')).toBe(true);
        expect(document.documentElement.classList.contains('theme-light')).toBe(true);
        expect(document.documentElement.classList.contains('theme-sepia')).toBe(false);

        theme.setTheme('dark');
        await nextTick();

        expect(document.documentElement.classList.contains('theme-dark')).toBe(true);
        expect(document.documentElement.classList.contains('theme-light')).toBe(false);
        expect(document.documentElement.classList.contains('app-root')).toBe(true);

        scope.stop();

        expect(document.documentElement.classList.contains('app-root')).toBe(true);
        expect(document.documentElement.classList.contains('theme-dark')).toBe(false);
        expect(document.documentElement.classList.contains('theme-sepia')).toBe(true);
    });

    it('ref-counts consumers before removing the root theme', async () => {
        const { useTheme, store } = await loadReaderTheme();
        const firstScope = effectScope();
        const secondScope = effectScope();

        firstScope.run(() => {
            useTheme();
        });
        secondScope.run(() => {
            useTheme();
        });

        store.setTheme('dark');
        await nextTick();
        expect(document.documentElement.classList.contains('theme-dark')).toBe(true);

        firstScope.stop();
        expect(document.documentElement.classList.contains('theme-dark')).toBe(true);

        secondScope.stop();
        expect(document.documentElement.classList.contains('theme-dark')).toBe(false);
    });
});
