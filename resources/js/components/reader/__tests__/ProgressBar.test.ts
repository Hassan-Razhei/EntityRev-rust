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
import ProgressBar from '../ProgressBar.vue';

const wrappers: VueWrapper[] = [];

const mountBar = (progress = 42) => {
    const wrapper = mount(ProgressBar, { props: { progress } });
    wrappers.push(wrapper);

    return wrapper;
};

beforeEach(() => {
    const store = useReaderStore();
    store.theme = 'light';
    document.documentElement.className = '';
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    document.documentElement.className = '';
    vi.restoreAllMocks();
});

describe('Reader ProgressBar', () => {
    it('exposes progressbar semantics and the current progress width', () => {
        const wrapper = mountBar(42);
        const root = wrapper.find('[role="progressbar"]');
        const bar = wrapper.find('[style*="width: 42%"]');

        expect(root.attributes('aria-label')).toBe('تقدم القراءة');
        expect(root.attributes('aria-valuemin')).toBe('0');
        expect(root.attributes('aria-valuemax')).toBe('100');
        expect(root.attributes('aria-valuenow')).toBe('42');
        expect(bar.exists()).toBe(true);
        expect(wrapper.find('[role="progressbar"] > div').classes()).toContain('bg-blue-600');
    });

    it('rounds the aria-valuenow while keeping the exact width', () => {
        const wrapper = mountBar(42.6);

        expect(wrapper.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('43');
        expect(wrapper.find('[style*="width: 42.6%"]').exists()).toBe(true);
    });

    it('uses the accent background from the active reader theme', async () => {
        const store = useReaderStore();
        const wrapper = mountBar(10);
        const bar = () => wrapper.find('[role="progressbar"] > div');

        expect(bar().classes()).toContain('bg-blue-600');

        store.theme = 'dark';
        await nextTick();
        expect(bar().classes()).toContain('bg-blue-400');

        store.theme = 'sepia';
        await nextTick();
        expect(bar().classes()).toContain('bg-[#8c6239]');
    });
});
