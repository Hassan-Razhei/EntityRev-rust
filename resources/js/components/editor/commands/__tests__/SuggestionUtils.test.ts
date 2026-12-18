import type { Editor } from '@tiptap/core';
import { describe, expect, it, vi } from 'vite-plus/test';

import { COMMAND_ITEMS, filterCommandItems } from '../SuggestionUtils';

const makeEditor = () => {
    const chain = {
        focus: vi.fn().mockReturnThis(),
        deleteRange: vi.fn().mockReturnThis(),
        toggleHeading: vi.fn().mockReturnThis(),
        toggleBulletList: vi.fn().mockReturnThis(),
        setParagraph: vi.fn().mockReturnThis(),
        insertFootnote: vi.fn().mockReturnThis(),
        run: vi.fn().mockReturnThis(),
    };

    return { editor: { chain: () => chain } as unknown as Editor, chain };
};

const item = (title: string) => COMMAND_ITEMS.find((entry) => entry.title === title)!;

describe('slash command catalogue', () => {
    it('matches titles with tatweel and diacritics', () => {
        expect(filterCommandItems('عنوان').some((entry) => entry.title.includes('عـنوان'))).toBe(true);
        expect(filterCommandItems('عَنْوان').some((entry) => entry.title.includes('عـنوان'))).toBe(true);
        expect(filterCommandItems('اقتباس').some((entry) => entry.title.includes('اقـتباس'))).toBe(true);
    });

    it('returns everything for an empty query and filters by title', () => {
        expect(filterCommandItems('')).toHaveLength(COMMAND_ITEMS.length);
        expect(filterCommandItems('حاشية').map((entry) => entry.title)).toEqual(['حاشية علمية']);
    });

    it('returns nothing when the query matches no item', () => {
        expect(filterCommandItems('لا يوجد')).toEqual([]);
    });

    it('routes heading commands through the shared command registry', () => {
        const { editor, chain } = makeEditor();
        const range = { from: 1, to: 4 };

        item('عـنوان 2').command({ editor, range });

        expect(chain.deleteRange).toHaveBeenCalledWith(range);
        expect(chain.toggleHeading).toHaveBeenCalledWith({ level: 2 });
        expect(chain.run).toHaveBeenCalled();
    });

    it('inserts a footnote with the comment type', () => {
        const { editor, chain } = makeEditor();
        const range = { from: 1, to: 4 };

        item('حاشية علمية').command({ editor, range });

        expect(chain.deleteRange).toHaveBeenCalledWith(range);
        expect(chain.insertFootnote).toHaveBeenCalledWith({ type: 'comment' });
        expect(chain.run).toHaveBeenCalled();
    });
});
