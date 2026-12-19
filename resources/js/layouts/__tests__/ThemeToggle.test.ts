// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import ThemeToggle from '../ThemeToggle.vue';

const wrappers: Array<{ unmount: () => void }> = [];

function mockPrefersDark(matches: boolean): void {
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
            matches,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })),
    });
}

function mountToggle(): ReturnType<typeof mount> {
    const wrapper = mount(ThemeToggle);
    wrappers.push(wrapper);
    return wrapper;
}

beforeEach(() => {
    mockPrefersDark(false);
    localStorage.clear();
    document.documentElement.classList.remove('dark');
});

afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    document.documentElement.classList.remove('dark');
    localStorage.clear();
});

describe('ThemeToggle', () => {
    it('defaults to light when the system prefers light and no theme is stored', async () => {
        const wrapper = mountToggle();
        await nextTick();

        const button = wrapper.find('[data-test="theme-toggle"]');
        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(localStorage.getItem('theme')).toBeNull();
        expect(button.attributes('aria-pressed')).toBe('false');
        expect(button.attributes('aria-label')).toBe('التبديل إلى المظهر الداكن');
    });

    it('follows prefers-color-scheme: dark when no theme is stored', async () => {
        mockPrefersDark(true);
        const wrapper = mountToggle();
        await nextTick();

        const button = wrapper.find('[data-test="theme-toggle"]');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(button.attributes('aria-pressed')).toBe('true');
        expect(button.attributes('aria-label')).toBe('التبديل إلى المظهر الفاتح');
        expect(button.find('svg path').attributes('d')).toContain('M12 3v1');
    });

    it('honors a stored theme over the system preference', async () => {
        localStorage.setItem('theme', 'light');
        mockPrefersDark(true);

        const wrapper = mountToggle();
        await nextTick();
        expect(document.documentElement.classList.contains('dark')).toBe(false);

        wrapper.unmount();
        localStorage.setItem('theme', 'dark');
        mockPrefersDark(false);

        const second = mountToggle();
        await nextTick();
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(second.find('[data-test="theme-toggle"]').attributes('aria-pressed')).toBe('true');
    });

    it('toggles the document class, localStorage, icon, and accessible state', async () => {
        const wrapper = mountToggle();
        await nextTick();

        const button = wrapper.find('[data-test="theme-toggle"]');

        await button.trigger('click');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(localStorage.getItem('theme')).toBe('dark');
        expect(button.attributes('aria-pressed')).toBe('true');
        expect(button.attributes('aria-label')).toBe('التبديل إلى المظهر الفاتح');
        expect(button.find('svg path').attributes('d')).toContain('M12 3v1');

        await button.trigger('click');
        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(localStorage.getItem('theme')).toBe('light');
        expect(button.attributes('aria-pressed')).toBe('false');
        expect(button.attributes('aria-label')).toBe('التبديل إلى المظهر الداكن');
        expect(button.find('svg path').attributes('d')).toContain('M20.354');
    });

    it('restores the stored theme when mounted again', async () => {
        const wrapper = mountToggle();
        await nextTick();

        await wrapper.find('[data-test="theme-toggle"]').trigger('click');
        expect(localStorage.getItem('theme')).toBe('dark');

        wrapper.unmount();
        document.documentElement.classList.remove('dark');

        mountToggle();
        await nextTick();
        expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
});
