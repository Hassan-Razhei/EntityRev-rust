// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vite-plus/test';

import ResizeHandles from '../ResizeHandles.vue';

describe('ResizeHandles', () => {
    it('renders the corner and edge handles', () => {
        const wrapper = mount(ResizeHandles);

        expect(wrapper.find('.resize-handle').exists()).toBe(true);
        expect(wrapper.find('.resize-handle-e').exists()).toBe(true);
        expect(wrapper.find('.resize-handle-s').exists()).toBe(true);
    });

    it('emits start-resize with the pointer event and direction from each handle', async () => {
        const wrapper = mount(ResizeHandles);
        const handles: Array<[string, string]> = [
            ['.resize-handle', 'se'],
            ['.resize-handle-e', 'e'],
            ['.resize-handle-s', 's'],
        ];

        for (const [selector, direction] of handles) {
            await wrapper.find(selector).trigger('pointerdown', { clientX: 10, clientY: 20 });

            const emitted = wrapper.emitted('start-resize')!;
            const [event, emittedDirection] = emitted[emitted.length - 1];
            expect(emittedDirection).toBe(direction);
            expect((event as PointerEvent).clientX).toBe(10);
            expect((event as PointerEvent).clientY).toBe(20);
        }
    });

    it('prevents default and stops propagation on pointerdown', () => {
        const wrapper = mount(ResizeHandles);
        let parentCalls = 0;
        wrapper.element.addEventListener('pointerdown', () => {
            parentCalls += 1;
        });

        for (const selector of ['.resize-handle', '.resize-handle-e', '.resize-handle-s']) {
            const event = new Event('pointerdown', { bubbles: true, cancelable: true });
            wrapper.find(selector).element.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
        }

        expect(parentCalls).toBe(0);
        expect(wrapper.emitted('start-resize')).toHaveLength(3);
    });
});
