// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import SplitPane from '../SplitPane.vue';

const PANE_WIDTH = 1000;

const mountPane = () =>
    mount(SplitPane, {
        props: { persistenceKey: '' },
        slots: {
            'pane-1': '<div>one</div>',
            'pane-2': '<div>two</div>',
        },
    });

const stubContainerWidth = (wrapper: ReturnType<typeof mountPane>) => {
    const container = wrapper.find('.flex.h-full').element as HTMLElement;

    container.getBoundingClientRect = () =>
        ({
            left: 0,
            top: 0,
            right: PANE_WIDTH,
            bottom: 400,
            width: PANE_WIDTH,
            height: 400,
            x: 0,
            y: 0,
            toJSON: () => ({}),
        }) as DOMRect;
};

const startResize = async (wrapper: ReturnType<typeof mountPane>) => {
    await wrapper.find('.cursor-col-resize').trigger('mousedown');
    await nextTick();
};

const dispatchMouseMove = (clientX = 640) => {
    window.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY: 120 }));
};

describe('SplitPane resize cleanup', () => {
    beforeEach(() => {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    });

    afterEach(() => {
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    });

    it('moves the split while dragging and persists nothing without a key', async () => {
        const wrapper = mountPane();
        stubContainerWidth(wrapper);
        await startResize(wrapper);

        expect(wrapper.vm.isResizing).toBe(true);
        expect(document.body.style.cursor).toBe('col-resize');

        dispatchMouseMove(640);
        await nextTick();

        expect(wrapper.vm.splitPercent).toBeCloseTo(64);

        wrapper.vm.stopResize();
        expect(wrapper.vm.isResizing).toBe(false);

        wrapper.unmount();
    });

    it('stops applying resize moves after the pane is unmounted', async () => {
        const wrapper = mountPane();
        stubContainerWidth(wrapper);
        await startResize(wrapper);

        const percentBeforeUnmount = wrapper.vm.splitPercent;

        expect(wrapper.vm.isResizing).toBe(true);

        wrapper.unmount();
        dispatchMouseMove();

        expect(wrapper.vm.splitPercent).toBe(percentBeforeUnmount);
        expect(document.body.style.cursor).toBe('');
        expect(document.body.style.userSelect).toBe('');
    });

    it('stops resizing when the window loses focus', async () => {
        const wrapper = mountPane();
        stubContainerWidth(wrapper);
        await startResize(wrapper);

        const percentBeforeBlur = wrapper.vm.splitPercent;

        window.dispatchEvent(new Event('blur'));
        await nextTick();

        expect(wrapper.vm.isResizing).toBe(false);
        expect(document.body.style.cursor).toBe('');
        expect(document.body.style.userSelect).toBe('');

        dispatchMouseMove(720);

        expect(wrapper.vm.splitPercent).toBe(percentBeforeBlur);

        wrapper.unmount();
    });
});
