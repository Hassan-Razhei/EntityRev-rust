import type { Editor } from '@tiptap/core';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import type { CommandItem } from '../SuggestionUtils';
import { useCommandMenu } from '../commandMenu';

const makeItem = (title: string): CommandItem => ({
    title,
    icon: title,
    command: vi.fn(),
});

const editor = {} as Editor;
const range = { from: 1, to: 4 };
const rect = { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 };

describe('command menu store', () => {
    const menu = useCommandMenu();

    beforeEach(() => {
        menu.close();
    });

    it('opens with the first item selected', () => {
        const items = [makeItem('one'), makeItem('two')];

        menu.open({ editor, items, query: 'o', range, rect });

        expect(menu.isOpen).toBe(true);
        expect(menu.items).toEqual(items);
        expect(menu.query).toBe('o');
        expect(menu.range).toEqual(range);
        expect(menu.rect).toEqual(rect);
        expect(menu.selectedIndex).toBe(0);
    });

    it('wraps the selection while moving', () => {
        menu.open({ editor, items: [makeItem('one'), makeItem('two')], query: '', range, rect });

        menu.move(1);
        expect(menu.selectedIndex).toBe(1);

        menu.move(1);
        expect(menu.selectedIndex).toBe(0);

        menu.move(-1);
        expect(menu.selectedIndex).toBe(1);
    });

    it('does not move without items', () => {
        menu.open({ editor, items: [], query: '', range, rect });

        menu.move(1);

        expect(menu.selectedIndex).toBe(0);
    });

    it('keeps the selection while the item list is unchanged and resets it when it changes', () => {
        menu.open({ editor, items: [makeItem('one'), makeItem('two')], query: '', range, rect });
        menu.move(1);

        menu.update({ items: [makeItem('one'), makeItem('two')], query: 'x', range, rect });
        expect(menu.selectedIndex).toBe(1);

        menu.update({ items: [makeItem('three')], query: 'y', range, rect });
        expect(menu.selectedIndex).toBe(0);
    });

    it('closes before running the selected command', () => {
        const items = [makeItem('one'), makeItem('two')];

        menu.open({ editor, items, query: '', range, rect });
        menu.move(1);
        menu.select();

        expect(items[1].command).toHaveBeenCalledWith({ editor, range });
        expect(menu.isOpen).toBe(false);
        expect(menu.items).toEqual([]);
        expect(menu.range).toBeNull();
    });

    it('does nothing when there is no selection range or editor', () => {
        const item = makeItem('one');

        menu.open({ editor, items: [item], query: '', range, rect });
        menu.close();
        menu.select(0);

        expect(item.command).not.toHaveBeenCalled();
    });
});
