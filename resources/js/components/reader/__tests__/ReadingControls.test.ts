// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@inertiajs/vue3', () => ({
    router: {
        visit: vi.fn(),
        reload: vi.fn(),
    },
}));

import { useReaderStore } from '../../../composables/readerStore';
import ReadingControls from '../ReadingControls.vue';

const store = () => useReaderStore();
const wrappers: VueWrapper[] = [];

const mountControls = (isOpen = true) => {
    const wrapper = mount(ReadingControls, {
        props: { isOpen },
        attachTo: document.body,
    });
    wrappers.push(wrapper);

    return wrapper;
};

beforeEach(() => {
    localStorage.clear();
    const reader = store();

    reader.theme = 'light';
    reader.fontSize = 18;
    document.documentElement.className = '';
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    localStorage.clear();
    vi.restoreAllMocks();
    document.documentElement.className = '';
    document.body.innerHTML = '';
});

describe('Reader ReadingControls accessibility', () => {
    it('exposes dialog semantics and an accessible close button', async () => {
        const wrapper = mountControls(true);
        const dialog = wrapper.find('[role="dialog"]');

        expect(dialog.exists()).toBe(true);
        expect(dialog.attributes('aria-modal')).toBe('true');
        expect(dialog.attributes('aria-labelledby')).toBe('reading-controls-title');
        expect(wrapper.find('#reading-controls-title').text()).toBe('إعدادات القراءة');
        expect(wrapper.find('[aria-label="إغلاق إعدادات القراءة"]').exists()).toBe(true);

        const closed = mountControls(false);
        expect(closed.find('[role="dialog"]').exists()).toBe(false);

        await closed.setProps({ isOpen: true });
        await nextTick();
        expect(closed.find('[role="dialog"]').exists()).toBe(true);
    });

    it('emits close from the close button and the backdrop only', async () => {
        const wrapper = mountControls(true);
        const dialog = wrapper.find('[role="dialog"]');

        await wrapper.find('[aria-label="إغلاق إعدادات القراءة"]').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(1);

        await dialog.trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(1);

        await wrapper.find('.fixed.inset-0').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(2);
    });

    it('closes on Escape only while open', async () => {
        const open = mountControls(true);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await nextTick();
        expect(open.emitted('close')).toHaveLength(1);

        const closed = mountControls(false);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await nextTick();
        expect(closed.emitted('close')).toBeUndefined();
    });

    it('moves focus inside on open and restores it on close', async () => {
        const outside = document.createElement('button');
        outside.textContent = 'outside';
        document.body.appendChild(outside);
        outside.focus();

        const wrapper = mountControls(true);
        await nextTick();
        await nextTick();

        const dialog = wrapper.find('[role="dialog"]').element as HTMLElement;

        expect(dialog.contains(document.activeElement)).toBe(true);

        await wrapper.setProps({ isOpen: false });
        await nextTick();

        expect(document.activeElement).toBe(outside);
    });

    it('traps Tab and Shift+Tab inside the dialog', async () => {
        const wrapper = mountControls(true);
        await nextTick();
        await nextTick();

        const dialog = wrapper.find('[role="dialog"]').element as HTMLElement;
        const focusable = Array.from(
            dialog.querySelectorAll<HTMLElement>(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
        );
        const first = focusable[0] as HTMLElement;
        const last = focusable[focusable.length - 1] as HTMLElement;

        expect(focusable.length).toBeGreaterThan(1);

        last.focus();
        expect(document.activeElement).toBe(last);

        const forward = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
        document.dispatchEvent(forward);

        expect(forward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(first);

        const backward = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
        document.dispatchEvent(backward);

        expect(backward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(last);
    });

    it('applies themes from the theme buttons and updates the root class', async () => {
        const reader = store();
        const setThemeSpy = vi.spyOn(reader, 'setTheme');
        const wrapper = mountControls(true);
        await nextTick();

        const themeButtons = wrapper
            .findAll('button')
            .filter((button) => ['فاتح', 'داكن', 'قديم'].includes(button.text().trim()));

        expect(themeButtons).toHaveLength(3);

        await themeButtons[1]?.trigger('click');
        await nextTick();

        expect(setThemeSpy).toHaveBeenCalledWith('dark');
        expect(reader.theme).toBe('dark');
        expect(localStorage.getItem('reader_theme')).toBe('dark');
        expect(document.documentElement.classList.contains('theme-dark')).toBe(true);
        expect(themeButtons[1]?.classes()).toContain('border-blue-500');
        expect(themeButtons[0]?.classes()).not.toContain('border-blue-500');

        await themeButtons[2]?.trigger('click');
        await nextTick();

        expect(reader.theme).toBe('sepia');
        expect(document.documentElement.classList.contains('theme-sepia')).toBe(true);
    });

    it('clamps font size changes and updates the size controls', async () => {
        const reader = store();

        reader.fontSize = 12;
        const wrapper = mountControls(true);
        await nextTick();

        const smaller = () => wrapper.find('[aria-label="تصغير الخط"]');
        const larger = () => wrapper.find('[aria-label="تكبير الخط"]');
        const range = wrapper.find('input[type="range"]');

        expect(range.attributes('min')).toBe('12');
        expect(range.attributes('max')).toBe('32');
        expect(range.attributes('step')).toBe('2');
        expect(smaller().attributes('disabled')).toBeDefined();
        expect(larger().attributes('disabled')).toBeUndefined();

        await larger().trigger('click');
        await nextTick();

        expect(reader.fontSize).toBe(14);
        expect(localStorage.getItem('reader_font_size')).toBe('14');
        expect(wrapper.find('p[style*="font-size: 14px"]').exists()).toBe(true);

        await smaller().trigger('click');
        expect(reader.fontSize).toBe(12);

        reader.fontSize = 32;
        await nextTick();

        expect(larger().attributes('disabled')).toBeDefined();
        expect(smaller().attributes('disabled')).toBeUndefined();

        await smaller().trigger('click');
        expect(reader.fontSize).toBe(30);
    });
});
