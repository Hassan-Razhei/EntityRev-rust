import { describe, expect, it } from 'vite-plus/test';

import { getPlayerShortcut, getPlayerVolumeShortcut } from '../playerShortcuts';

type EventOverrides = Partial<{
    key: string;
    target: unknown;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    defaultPrevented: boolean;
}>;

const event = (key: string, overrides: EventOverrides = {}): KeyboardEvent =>
    ({
        key,
        target: { tagName: 'BODY', isContentEditable: false },
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        ...overrides,
    }) as unknown as KeyboardEvent;

describe('getPlayerShortcut', () => {
    it('ignores events while the player is closed, collapsed or missing', () => {
        expect(getPlayerShortcut(event(' '), { isOpen: false })).toBeNull();
        expect(getPlayerShortcut(event('m'), { isOpen: true, isCollapsed: true })).toBeNull();
        expect(getPlayerShortcut(null, { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(undefined, { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event(' '))).toBeNull();
    });

    it('ignores shortcuts typed into editable targets', () => {
        expect(getPlayerShortcut(event(' ', { target: { tagName: 'INPUT' } }), { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event('m', { target: { tagName: 'TEXTAREA' } }), { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event('f', { target: { tagName: 'SELECT' } }), { isOpen: true })).toBeNull();
        expect(
            getPlayerShortcut(event('ArrowRight', { target: { tagName: 'DIV', isContentEditable: true } }), {
                isOpen: true,
            }),
        ).toBeNull();
    });

    it('ignores shortcuts when a focused interactive control owns the keyboard', () => {
        expect(getPlayerShortcut(event(' ', { target: { tagName: 'BUTTON' } }), { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event('f', { target: { tagName: 'A' } }), { isOpen: true })).toBeNull();
        expect(
            getPlayerShortcut(
                event('m', {
                    target: {
                        tagName: 'DIV',
                        getAttribute: (name: string) => (name === 'role' ? 'button' : null),
                    },
                }),
                { isOpen: true },
            ),
        ).toBeNull();
        expect(
            getPlayerVolumeShortcut(event('ArrowUp', { target: { tagName: 'BUTTON' } }), { isOpen: true }),
        ).toBeNull();
    });

    it('ignores shortcuts already handled by a focused control', () => {
        expect(getPlayerShortcut(event(' ', { defaultPrevented: true }), { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event('m', { defaultPrevented: true }), { isOpen: true })).toBeNull();
        expect(getPlayerVolumeShortcut(event('ArrowUp', { defaultPrevented: true }), { isOpen: true })).toBeNull();
    });

    it('ignores shortcuts carrying ctrl, meta or alt modifiers', () => {
        expect(getPlayerShortcut(event('m', { ctrlKey: true }), { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event('m', { metaKey: true }), { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event('m', { altKey: true }), { isOpen: true })).toBeNull();
    });

    it('maps the open-player shortcuts case-insensitively', () => {
        expect(getPlayerShortcut(event(' '), { isOpen: true })).toBe('toggle-play');
        expect(getPlayerShortcut(event('ArrowRight'), { isOpen: true })).toBe('seek-forward');
        expect(getPlayerShortcut(event('arrowright'), { isOpen: true })).toBe('seek-forward');
        expect(getPlayerShortcut(event('ArrowLeft'), { isOpen: true })).toBe('seek-backward');
        expect(getPlayerShortcut(event('M'), { isOpen: true })).toBe('toggle-mute');
        expect(getPlayerShortcut(event('f'), { isOpen: true })).toBe('toggle-fullscreen');
    });

    it('returns null for unrelated keys including volume arrows', () => {
        expect(getPlayerShortcut(event('ArrowUp'), { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event('ArrowDown'), { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event('Escape'), { isOpen: true })).toBeNull();
        expect(getPlayerShortcut(event('x'), { isOpen: true })).toBeNull();
    });
});

describe('getPlayerVolumeShortcut', () => {
    it('maps volume arrows only while the player is open and active', () => {
        expect(getPlayerVolumeShortcut(event('ArrowUp'), { isOpen: true })).toBe('volume-up');
        expect(getPlayerVolumeShortcut(event('ArrowDown'), { isOpen: true })).toBe('volume-down');
        expect(getPlayerVolumeShortcut(event('ArrowUp'), { isOpen: false })).toBeNull();
        expect(getPlayerVolumeShortcut(event('ArrowUp'), { isOpen: true, isCollapsed: true })).toBeNull();
        expect(getPlayerVolumeShortcut(null, { isOpen: true })).toBeNull();
    });

    it('respects editable targets and modifiers', () => {
        expect(
            getPlayerVolumeShortcut(event('ArrowUp', { target: { tagName: 'INPUT' } }), { isOpen: true }),
        ).toBeNull();
        expect(
            getPlayerVolumeShortcut(event('ArrowDown', { target: { tagName: 'TEXTAREA' } }), { isOpen: true }),
        ).toBeNull();
        expect(getPlayerVolumeShortcut(event('ArrowDown', { ctrlKey: true }), { isOpen: true })).toBeNull();
        expect(getPlayerVolumeShortcut(event('ArrowDown', { altKey: true }), { isOpen: true })).toBeNull();
    });

    it('ignores other keys and case variants of the arrow names', () => {
        expect(getPlayerVolumeShortcut(event('arrowup'), { isOpen: true })).toBeNull();
        expect(getPlayerVolumeShortcut(event(' '), { isOpen: true })).toBeNull();
        expect(getPlayerVolumeShortcut(event('ArrowLeft'), { isOpen: true })).toBeNull();
    });
});
