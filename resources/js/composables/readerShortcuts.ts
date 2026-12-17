// ─── Reader keyboard shortcuts ────────────────────────────────────────────
// Map a reader keydown event to an action, respecting RTL and editable targets.

import { hasModifier, isEditableTarget } from './keyboard';

export type ReaderAction =
    | 'previous'
    | 'next'
    | 'toggle-fullscreen'
    | 'toggle-toc'
    | 'toggle-search'
    | 'toggle-settings';

export interface ReaderShortcutOptions {
    rtl?: boolean;
    authenticated?: boolean;
}

export function getReaderShortcut(
    event: KeyboardEvent | null | undefined,
    { rtl = true, authenticated = true }: ReaderShortcutOptions = {},
): ReaderAction | null {
    if (!event || isEditableTarget(event.target)) {
        return null;
    }

    if ((event.ctrlKey || event.metaKey) && event.key === ',') {
        return 'toggle-settings';
    }

    if (hasModifier(event)) {
        return null;
    }

    switch (event.key) {
        case 'ArrowRight':
            return rtl ? 'previous' : 'next';
        case 'ArrowLeft':
            return rtl ? 'next' : 'previous';
        case 'f':
        case 'F':
            return 'toggle-fullscreen';
        case 't':
        case 'T':
            return 'toggle-toc';
        case '/':
            return authenticated ? 'toggle-search' : null;
        default:
            return null;
    }
}
