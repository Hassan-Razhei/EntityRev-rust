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

/** Whether the event carries ctrl, cmd or alt. */
export function hasModifier(
    event: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } | null | undefined,
): boolean {
    return Boolean(event?.ctrlKey || event?.metaKey || event?.altKey);
}
