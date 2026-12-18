// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useMediaStore } from '../../../composables/mediaStore';
import PlayerMenu from '../PlayerMenu.vue';

const resetStore = () => {
    const store = useMediaStore();
    store.cancelDrag();
    store.cancelResize();
    store.isDocked = false;
    store.isIntegrated = false;
    store.isMaximized = false;
    store.sizeMode = 'standard';
    store.windowPos = { left: 343, top: 150 };
    store.dimensions = { width: 500, height: 480 };
    store.isCollapsed = false;
};

beforeEach(() => {
    resetStore();
});

afterEach(() => {
    resetStore();
    vi.restoreAllMocks();
});

describe('PlayerMenu', () => {
    it('renders nothing while closed', () => {
        const wrapper = mount(PlayerMenu, { props: { isOpen: false } });

        expect(wrapper.find('[role="menu"]').exists()).toBe(false);
    });

    it('exposes a labelled menu with reset and shortcut items', () => {
        const wrapper = mount(PlayerMenu, { props: { isOpen: true } });

        expect(wrapper.find('[role="menu"]').attributes('aria-label')).toBe('قائمة المشغّل');
        const items = wrapper.findAll('[role="menuitem"]');
        expect(items).toHaveLength(2);
        expect(items[0].text()).toContain('إعادة ضبط الموضع');
        expect(items[1].text()).toContain('دليل الاختصارات');
        expect(wrapper.text()).toContain('EntPlayer v2.1');
    });

    it('resets the layout and emits close when reset is chosen', async () => {
        const store = useMediaStore();
        const resetSpy = vi.spyOn(store, 'resetLayout');
        store.type = 'audio';
        store.windowPos = { left: 500, top: 400 };
        store.dimensions = { width: 700, height: 500 };
        store.sizeMode = 'full';
        store.isMaximized = true;
        store.isCollapsed = true;

        const wrapper = mount(PlayerMenu, { props: { isOpen: true } });
        await wrapper.findAll('[role="menuitem"]')[0].trigger('click');

        expect(resetSpy).toHaveBeenCalledTimes(1);
        expect(store.windowPos).toEqual({ left: 20, top: 130 });
        expect(store.dimensions).toEqual({ width: 500, height: 240 });
        expect(store.sizeMode).toBe('standard');
        expect(store.isMaximized).toBe(false);
        expect(store.isCollapsed).toBe(false);
        expect(wrapper.emitted('close')).toHaveLength(1);
    });

    it('emits show-shortcuts and closes on overlay clicks', async () => {
        const wrapper = mount(PlayerMenu, { props: { isOpen: true } });

        await wrapper.findAll('[role="menuitem"]')[1].trigger('click');
        expect(wrapper.emitted('show-shortcuts')).toHaveLength(1);

        const overlay = wrapper.find('.fixed.inset-0');
        await overlay.trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(1);
    });
});
