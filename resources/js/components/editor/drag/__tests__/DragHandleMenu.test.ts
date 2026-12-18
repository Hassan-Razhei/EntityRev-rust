// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { Editor } from '@tiptap/core';
import { describe, expect, it, vi } from 'vite-plus/test';

import DragHandleMenu from '../DragHandleMenu.vue';

const createEditor = () => {
    const dom = document.createElement('div');
    const state = { destroyed: false };

    const editor = {
        get isDestroyed() {
            return state.destroyed;
        },
        get view() {
            if (state.destroyed) {
                throw new Error('The editor view is not available.');
            }

            return { dom };
        },
    };

    return { editor: editor as unknown as Editor, dom, state };
};

describe('DragHandleMenu lifecycle', () => {
    it('removes its listeners on unmount even after the editor is destroyed', () => {
        const { editor, dom, state } = createEditor();
        const addDomListener = vi.spyOn(dom, 'addEventListener');
        const removeDomListener = vi.spyOn(dom, 'removeEventListener');
        const removeWindowListener = vi.spyOn(window, 'removeEventListener');

        const wrapper = mount(DragHandleMenu, {
            props: { editor },
            global: { stubs: { Teleport: true } },
        });

        expect(addDomListener).toHaveBeenCalledWith('pointermove', expect.any(Function));
        expect(addDomListener).toHaveBeenCalledWith('pointerleave', expect.any(Function));

        state.destroyed = true;

        expect(() => wrapper.unmount()).not.toThrow();
        expect(removeDomListener).toHaveBeenCalledWith('pointermove', expect.any(Function));
        expect(removeDomListener).toHaveBeenCalledWith('pointerleave', expect.any(Function));
        expect(removeWindowListener).toHaveBeenCalledWith('scroll', expect.any(Function), true);
    });
});
