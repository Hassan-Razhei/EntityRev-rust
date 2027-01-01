// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { confirmAction } from '../confirmDialog';

const getOverlay = (): HTMLElement | null => document.body.firstElementChild as HTMLElement | null;

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (typeof document !== 'undefined') {
        document.body.innerHTML = '';
        document.documentElement.classList.remove('dark');
    }
});

describe('confirmAction', () => {
    it('resolves false when there is no document', async () => {
        vi.stubGlobal('document', undefined);

        await expect(confirmAction()).resolves.toBe(false);
    });

    it('renders a modal with the provided labels and focuses the confirm button', async () => {
        const promise = confirmAction({
            title: 'حذف العنصر',
            message: 'هل تريد المتابعة؟',
            confirmLabel: 'نعم احذف',
            cancelLabel: 'تراجع',
        });

        const overlay = getOverlay()!;
        const dialog = overlay.querySelector('[role="dialog"]') as HTMLElement;

        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(dialog.textContent).toContain('حذف العنصر');
        expect(dialog.textContent).toContain('هل تريد المتابعة؟');

        const buttons = dialog.querySelectorAll('button');

        expect(buttons[0].textContent).toBe('تراجع');
        expect(buttons[1].textContent).toBe('نعم احذف');
        expect(document.activeElement).toBe(buttons[1]);

        buttons[1].click();

        await expect(promise).resolves.toBe(true);
        expect(getOverlay()).toBeNull();
    });

    it('resolves false and removes the dialog when cancel is clicked', async () => {
        const promise = confirmAction({ message: 'تأكيد' });
        const overlay = getOverlay()!;
        const cancel = overlay.querySelectorAll('button')[0] as HTMLButtonElement;

        cancel.click();

        await expect(promise).resolves.toBe(false);
        expect(getOverlay()).toBeNull();
    });

    it('resolves false on Escape and removes its keydown listener', async () => {
        const removeListener = vi.spyOn(document, 'removeEventListener');
        const promise = confirmAction({ message: 'تأكيد' });

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));

        await expect(promise).resolves.toBe(false);
        expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function));
        expect(getOverlay()).toBeNull();
    });

    it('links the description, uses dark surfaces in dark mode and keeps touch-sized buttons', async () => {
        document.documentElement.classList.add('dark');
        const promise = confirmAction({ title: 'حذف', message: 'هل تريد الحذف؟' });
        const overlay = getOverlay()!;
        const dialog = overlay.querySelector('[role="dialog"]') as HTMLElement;
        const description = dialog.querySelector('p') as HTMLElement;

        expect(description.id).toBeTruthy();
        expect(dialog.getAttribute('aria-describedby')).toBe(description.id);
        expect(dialog.style.background).toMatch(/#18181b|rgb\(24, 24, 27\)/);

        const buttons = Array.from(dialog.querySelectorAll('button')) as HTMLButtonElement[];
        expect(buttons.every((button) => button.style.minHeight === '44px')).toBe(true);

        buttons[1].click();
        document.documentElement.classList.remove('dark');
        await expect(promise).resolves.toBe(true);
    });

    it('resolves false when the overlay is clicked but not when the dialog is clicked', async () => {
        let settled = false;
        const promise = confirmAction({ message: 'تأكيد' }).then((result) => {
            settled = true;

            return result;
        });
        const overlay = getOverlay()!;
        const dialog = overlay.querySelector('[role="dialog"]') as HTMLElement;

        dialog.click();

        expect(settled).toBe(false);

        overlay.dispatchEvent(new MouseEvent('click', { bubbles: true }));

        await expect(promise).resolves.toBe(false);
    });
});

describe('confirmAction focus containment', () => {
    it('marks background elements inert while open and restores them on close', async () => {
        const background = document.createElement('div');
        background.textContent = 'background';
        document.body.append(background);

        const promise = confirmAction({ message: 'تأكيد' });

        expect(background.hasAttribute('inert')).toBe(true);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
        await expect(promise).resolves.toBe(false);
        expect(background.hasAttribute('inert')).toBe(false);
    });

    it('wraps Tab focus inside the dialog buttons', async () => {
        const promise = confirmAction({ message: 'تأكيد', cancelLabel: 'لا', confirmLabel: 'نعم' });
        const overlay = getOverlay()!;
        const buttons = Array.from(overlay.querySelectorAll('button')) as HTMLButtonElement[];
        const [cancel, confirm] = buttons;

        confirm.focus();
        const forward = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
        document.dispatchEvent(forward);
        expect(forward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(cancel);

        cancel.focus();
        const backward = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true });
        document.dispatchEvent(backward);
        expect(backward.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(confirm);

        cancel.click();
        await expect(promise).resolves.toBe(false);
    });
});
