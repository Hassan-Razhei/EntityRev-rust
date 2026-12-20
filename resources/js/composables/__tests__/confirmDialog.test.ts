// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { confirmAction } from '../confirmDialog';

const getOverlay = (): HTMLElement | null => document.body.firstElementChild as HTMLElement | null;

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (typeof document !== 'undefined') {
        document.body.innerHTML = '';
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
