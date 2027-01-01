// ─── Confirmation dialog ───────────────────────────────────────────────────
// Non-blocking confirmation dialog: resolves a Promise<boolean> instead of
// blocking the JS thread like window.confirm. Styling is inline so the
// dynamically created elements work without Tailwind JIT.

import { inertBackgroundOf, trapFocus } from './keyboard';

export interface ConfirmActionOptions {
    title?: string;
    message?: string;
    confirmLabel?: string;
    cancelLabel?: string;
}

let dialogId = 0;

/** Ask the user to confirm an action, resolving false when unavailable. */
export function confirmAction({
    title = 'تأكيد',
    message = '',
    confirmLabel = 'تأكيد',
    cancelLabel = 'إلغاء',
}: ConfirmActionOptions = {}): Promise<boolean> {
    if (typeof document === 'undefined') {
        return Promise.resolve(false);
    }

    return new Promise((resolve) => {
        const id = `confirm-dialog-${++dialogId}`;
        const descriptionId = `${id}-description`;
        const isDark = document.documentElement.classList.contains('dark');
        const palette = isDark
            ? {
                  surface: '#18181b',
                  border: '#3f3f46',
                  heading: '#fafafa',
                  body: '#d4d4d8',
                  cancelBackground: '#27272a',
                  cancelText: '#f4f4f5',
              }
            : {
                  surface: '#fff',
                  border: '#d1d5db',
                  heading: '#111827',
                  body: '#374151',
                  cancelBackground: '#fff',
                  cancelText: '#374151',
              };
        const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const overlay = document.createElement('div');
        overlay.setAttribute('role', 'presentation');
        Object.assign(overlay.style, {
            position: 'fixed',
            inset: '0',
            zIndex: '999999',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.55)',
            padding: '16px',
        });

        const dialog = document.createElement('div');
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-labelledby', id);
        dialog.setAttribute('aria-describedby', descriptionId);
        dialog.setAttribute('tabindex', '-1');
        Object.assign(dialog.style, {
            width: '100%',
            maxWidth: '420px',
            background: palette.surface,
            borderRadius: '12px',
            boxShadow: '0 20px 60px rgba(0, 0, 0, 0.35)',
            padding: '20px',
            direction: 'rtl',
            fontFamily: 'inherit',
        });

        const heading = document.createElement('h3');
        heading.id = id;
        heading.textContent = title;
        Object.assign(heading.style, {
            margin: '0 0 8px',
            fontSize: '16px',
            fontWeight: '700',
            color: palette.heading,
        });

        const body = document.createElement('p');
        body.id = descriptionId;
        body.textContent = message;
        Object.assign(body.style, {
            margin: '0 0 18px',
            fontSize: '13px',
            lineHeight: '1.7',
            color: palette.body,
        });

        const actions = document.createElement('div');
        Object.assign(actions.style, {
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
        });

        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.textContent = cancelLabel;
        Object.assign(cancelButton.style, {
            minHeight: '44px',
            padding: '7px 14px',
            borderRadius: '7px',
            border: `1px solid ${palette.border}`,
            background: palette.cancelBackground,
            color: palette.cancelText,
            cursor: 'pointer',
            fontSize: '12px',
        });

        const confirmButton = document.createElement('button');
        confirmButton.type = 'button';
        confirmButton.textContent = confirmLabel;
        Object.assign(confirmButton.style, {
            minHeight: '44px',
            padding: '7px 14px',
            borderRadius: '7px',
            border: '1px solid #dc2626',
            background: '#dc2626',
            color: '#fff',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: '700',
        });

        let releaseInert: (() => void) | null = null;

        const close = (result: boolean) => {
            document.removeEventListener('keydown', onKeyDown);
            releaseInert?.();
            releaseInert = null;
            overlay.remove();

            if (previouslyFocused?.isConnected) {
                previouslyFocused.focus();
            }

            resolve(result);
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                close(false);

                return;
            }

            trapFocus(event, dialog);
        };

        cancelButton.addEventListener('click', () => close(false));
        confirmButton.addEventListener('click', () => close(true));
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) {
                close(false);
            }
        });

        actions.append(cancelButton, confirmButton);
        dialog.append(heading, body, actions);
        overlay.append(dialog);
        document.body.append(overlay);
        releaseInert = inertBackgroundOf(overlay);
        document.addEventListener('keydown', onKeyDown);
        confirmButton.focus();
    });
}
