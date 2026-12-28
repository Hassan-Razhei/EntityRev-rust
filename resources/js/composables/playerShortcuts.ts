// ─── Player keyboard shortcuts ────────────────────────────────────────────
// Map keydown events to player actions. Hidden/collapsed players ignore keys.

import { hasModifier, isEditableTarget, isInteractiveTarget } from './keyboard';

export type PlayerShortcut = 'toggle-play' | 'seek-forward' | 'seek-backward' | 'toggle-mute' | 'toggle-fullscreen';

export type PlayerVolumeShortcut = 'volume-up' | 'volume-down';

export interface PlayerShortcutState {
    isOpen?: boolean;
    isCollapsed?: boolean;
}

function isShortcutBlocked(event: KeyboardEvent | null | undefined, state: PlayerShortcutState): boolean {
    return (
        !state.isOpen ||
        state.isCollapsed === true ||
        !event ||
        event.defaultPrevented === true ||
        isEditableTarget(event.target) ||
        isInteractiveTarget(event.target) ||
        hasModifier(event)
    );
}

/** Map a Player keydown event to an action. */
export function getPlayerShortcut(
    event: KeyboardEvent | null | undefined,
    { isOpen = false, isCollapsed = false }: PlayerShortcutState = {},
): PlayerShortcut | null {
    if (isShortcutBlocked(event, { isOpen, isCollapsed })) {
        return null;
    }

    switch (event?.key?.toLowerCase()) {
        case ' ':
            return 'toggle-play';
        case 'arrowright':
            return 'seek-forward';
        case 'arrowleft':
            return 'seek-backward';
        case 'm':
            return 'toggle-mute';
        case 'f':
            return 'toggle-fullscreen';
        default:
            return null;
    }
}

/** Volume arrows belong to the controls; they respect editable targets too. */
export function getPlayerVolumeShortcut(
    event: KeyboardEvent | null | undefined,
    { isOpen = false, isCollapsed = false }: PlayerShortcutState = {},
): PlayerVolumeShortcut | null {
    if (isShortcutBlocked(event, { isOpen, isCollapsed })) {
        return null;
    }

    if (event?.key === 'ArrowUp') {
        return 'volume-up';
    }

    if (event?.key === 'ArrowDown') {
        return 'volume-down';
    }

    return null;
}
