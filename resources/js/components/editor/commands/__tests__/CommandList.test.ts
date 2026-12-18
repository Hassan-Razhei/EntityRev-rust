// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { Editor } from '@tiptap/core';
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import CommandList from '../CommandList.vue';
import { useCommandMenu } from '../commandMenu';

const editor = {} as Editor;
const range = { from: 1, to: 3 };
const rect = { left: 10, top: 20, right: 30, bottom: 40, width: 20, height: 20 };

const makeItems = () => [
    { title: 'First', icon: '1', command: vi.fn() },
    { title: 'Second', icon: '2', command: vi.fn() },
];

describe('CommandList', () => {
    const menu = useCommandMenu();

    beforeEach(() => {
        menu.close();
    });

    it('selects an item by click and closes the menu', async () => {
        const items = makeItems();
        menu.open({ items, query: '', range, rect, editor });

        const wrapper = mount(CommandList);

        await wrapper.findAll('button')[1].trigger('click');

        expect(items[1].command).toHaveBeenCalledWith({ editor, range });
        expect(items[0].command).not.toHaveBeenCalled();
        expect(menu.isOpen).toBe(false);
    });

    it('marks the selected item and moves the selection in the shared menu state', async () => {
        const items = makeItems();
        menu.open({ items, query: '', range, rect, editor });

        const wrapper = mount(CommandList);

        expect(wrapper.findAll('button')[0].attributes('aria-selected')).toBe('true');

        menu.move(1);
        await nextTick();

        const buttons = wrapper.findAll('button');

        expect(buttons[0].attributes('aria-selected')).toBe('false');
        expect(buttons[1].attributes('aria-selected')).toBe('true');
    });

    it('renders the empty state when no command matches', () => {
        menu.open({ items: [], query: 'zzz', range, rect: null, editor });

        const wrapper = mount(CommandList);

        expect(wrapper.text()).toContain('لا توجد أوامر مطابقة');
        expect(wrapper.findAll('button')).toHaveLength(0);
    });
});
