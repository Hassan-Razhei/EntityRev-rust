import { describe, expect, it } from 'vite-plus/test';

import { hasModifier, isEditableTarget } from '../keyboard';

describe('keyboard helpers', () => {
    it('detects editable form fields and contenteditable targets', () => {
        expect(isEditableTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
        expect(isEditableTarget({ tagName: 'textarea' } as unknown as EventTarget)).toBe(true);
        expect(isEditableTarget({ tagName: 'Select' } as unknown as EventTarget)).toBe(true);
        expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
        expect(isEditableTarget({ tagName: 'DIV', isContentEditable: false } as unknown as EventTarget)).toBe(false);
        expect(isEditableTarget({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false);
        expect(isEditableTarget('input' as unknown as EventTarget)).toBe(false);
        expect(isEditableTarget(null)).toBe(false);
        expect(isEditableTarget(undefined)).toBe(false);
    });

    it('detects ctrl, cmd or alt modifiers', () => {
        expect(hasModifier({ ctrlKey: true })).toBe(true);
        expect(hasModifier({ metaKey: true })).toBe(true);
        expect(hasModifier({ altKey: true })).toBe(true);
        expect(hasModifier({ ctrlKey: true, altKey: true })).toBe(true);
        expect(hasModifier({ shiftKey: true } as { ctrlKey?: boolean })).toBe(false);
        expect(hasModifier({})).toBe(false);
        expect(hasModifier(null)).toBe(false);
        expect(hasModifier(undefined)).toBe(false);
    });
});
