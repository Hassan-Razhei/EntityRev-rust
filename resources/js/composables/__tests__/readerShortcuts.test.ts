import { describe, expect, it } from 'vite-plus/test';

import { getReaderShortcut } from '../readerShortcuts';

type EventOverrides = Partial<{
    key: string;
    target: unknown;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
}>;

const event = (key: string, overrides: EventOverrides = {}): KeyboardEvent =>
    ({
        key,
        target: { tagName: 'BODY', isContentEditable: false },
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        ...overrides,
    }) as unknown as KeyboardEvent;

describe('getReaderShortcut', () => {
    it('ignores missing events and editable targets', () => {
        expect(getReaderShortcut(null)).toBeNull();
        expect(getReaderShortcut(undefined)).toBeNull();
        expect(getReaderShortcut(event('f', { target: { tagName: 'INPUT' } }))).toBeNull();
        expect(getReaderShortcut(event('t', { target: { tagName: 'TEXTAREA' } }))).toBeNull();
        expect(getReaderShortcut(event('/', { target: { tagName: 'SELECT' } }))).toBeNull();
        expect(
            getReaderShortcut(event('ArrowRight', { target: { tagName: 'DIV', isContentEditable: true } })),
        ).toBeNull();
        expect(getReaderShortcut(event('f', { target: { tagName: 'input' } }))).toBeNull();
    });

    it('maps RTL arrows and keeps LTR arrows unchanged', () => {
        expect(getReaderShortcut(event('ArrowRight'))).toBe('previous');
        expect(getReaderShortcut(event('ArrowLeft'))).toBe('next');
        expect(getReaderShortcut(event('ArrowRight'), { rtl: true })).toBe('previous');
        expect(getReaderShortcut(event('ArrowLeft'), { rtl: true })).toBe('next');
        expect(getReaderShortcut(event('ArrowRight'), { rtl: false })).toBe('next');
        expect(getReaderShortcut(event('ArrowLeft'), { rtl: false })).toBe('previous');
    });

    it('maps the documented letter, search and settings shortcuts', () => {
        expect(getReaderShortcut(event('f'))).toBe('toggle-fullscreen');
        expect(getReaderShortcut(event('F'))).toBe('toggle-fullscreen');
        expect(getReaderShortcut(event('t'))).toBe('toggle-toc');
        expect(getReaderShortcut(event('T'))).toBe('toggle-toc');
        expect(getReaderShortcut(event('/'))).toBe('toggle-search');
        expect(getReaderShortcut(event(',', { ctrlKey: true }))).toBe('toggle-settings');
        expect(getReaderShortcut(event(',', { metaKey: true }))).toBe('toggle-settings');
    });

    it('ignores modifiers except Ctrl/Cmd+, and unknown keys', () => {
        expect(getReaderShortcut(event('f', { ctrlKey: true }))).toBeNull();
        expect(getReaderShortcut(event('t', { metaKey: true }))).toBeNull();
        expect(getReaderShortcut(event('f', { altKey: true }))).toBeNull();
        expect(getReaderShortcut(event('ArrowRight', { altKey: true }))).toBeNull();
        expect(getReaderShortcut(event(',', { altKey: true }))).toBeNull();
        expect(getReaderShortcut(event('x'))).toBeNull();
    });

    it('disables search for guests only', () => {
        expect(getReaderShortcut(event('/'))).toBe('toggle-search');
        expect(getReaderShortcut(event('/'), { authenticated: true })).toBe('toggle-search');
        expect(getReaderShortcut(event('/'), { authenticated: false })).toBeNull();
        expect(getReaderShortcut(event('f'), { authenticated: false })).toBe('toggle-fullscreen');
    });
});
