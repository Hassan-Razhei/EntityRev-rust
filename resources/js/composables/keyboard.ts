// ─── Keyboard helpers ──────────────────────────────────────────────────────
// Shared keyboard helpers for Studio interactions.

/** Whether the event target is a field that should keep its own key handling. */
export function isEditableTarget(target: EventTarget | null | undefined): boolean {
    if (!target || typeof target !== 'object') {
        return false;
    }

    const element = target as HTMLElement;
    const tag = element.tagName?.toLowerCase();

    return tag === 'input' || tag === 'textarea' || tag === 'select' || element.isContentEditable === true;
}

/** Whether the event target is an interactive control that owns its keys. */
export function isInteractiveTarget(target: EventTarget | null | undefined): boolean {
    if (!target || typeof target !== 'object') {
        return false;
    }

    const element = target as HTMLElement;
    const tag = element.tagName?.toLowerCase();

    if (isEditableTarget(target) || tag === 'button' || tag === 'a' || tag === 'summary') {
        return true;
    }

    const getAttribute = element.getAttribute;

    if (typeof getAttribute !== 'function') {
        return false;
    }

    const role = getAttribute.call(element, 'role');

    return (
        role === 'button' ||
        role === 'link' ||
        role === 'checkbox' ||
        role === 'radio' ||
        role === 'switch' ||
        role === 'tab' ||
        role === 'menuitem' ||
        role === 'option' ||
        role === 'slider' ||
        role === 'spinbutton' ||
        role === 'textbox' ||
        role === 'searchbox' ||
        role === 'combobox'
    );
}

/** Whether the event carries ctrl, cmd or alt. */
export function hasModifier(
    event: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } | null | undefined,
): boolean {
    return Boolean(event?.ctrlKey || event?.metaKey || event?.altKey);
}

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Focusable descendants of `container` in DOM order, skipping hidden or inert controls. */
export function getFocusableElements(container: HTMLElement | null | undefined): HTMLElement[] {
    if (!container) {
        return [];
    }

    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) =>
            !element.hasAttribute('disabled') &&
            !element.hasAttribute('inert') &&
            element.getAttribute('aria-hidden') !== 'true' &&
            element.getAttribute('tabindex') !== '-1',
    );
}

/** Keep Tab and Shift+Tab inside an open modal container. */
export function trapFocus(event: KeyboardEvent, container: HTMLElement | null | undefined): void {
    if (event.key !== 'Tab' || !container) {
        return;
    }

    const items = getFocusableElements(container);

    if (items.length === 0) {
        event.preventDefault();

        if (!container.hasAttribute('tabindex')) {
            container.setAttribute('tabindex', '-1');
        }

        container.focus();

        return;
    }

    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;

    if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
            event.preventDefault();
            last.focus();
        }

        return;
    }

    if (active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
    }
}

interface InertState {
    count: number;
    wasInert: boolean;
}

const inertStates = new Map<HTMLElement, InertState>();

/**
 * Mark everything outside `modal`'s ancestor chain inert while it stays open.
 * Returns a release callback that restores the previous inert state.
 */
export function inertBackgroundOf(modal: HTMLElement): () => void {
    if (typeof document === 'undefined') {
        return () => {};
    }

    const touched: HTMLElement[] = [];
    let node: HTMLElement | null = modal;

    while (node && node !== document.body && node.parentElement) {
        const parent: HTMLElement = node.parentElement;

        for (const sibling of Array.from(parent.children)) {
            if (sibling === node || !(sibling instanceof HTMLElement)) {
                continue;
            }

            const state = inertStates.get(sibling) ?? { count: 0, wasInert: sibling.hasAttribute('inert') };
            state.count += 1;
            inertStates.set(sibling, state);
            sibling.setAttribute('inert', '');
            touched.push(sibling);
        }

        node = parent;
    }

    let released = false;

    return () => {
        if (released) {
            return;
        }

        released = true;

        for (const element of touched.reverse()) {
            const state = inertStates.get(element);

            if (!state) {
                continue;
            }

            state.count -= 1;

            if (state.count <= 0) {
                inertStates.delete(element);

                if (!state.wasInert) {
                    element.removeAttribute('inert');
                }
            }
        }
    };
}
