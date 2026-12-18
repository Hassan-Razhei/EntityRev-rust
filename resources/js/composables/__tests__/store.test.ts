import { computed, ref, shallowRef } from 'vue';
import { describe, expect, it } from 'vite-plus/test';

import { createStore } from '../store';

describe('createStore', () => {
    it('unwraps refs into readable and writable properties', () => {
        const count = ref(1);
        const increment = () => {
            count.value += 1;
        };
        const store = createStore({ count, increment });

        expect(store.count).toBe(1);

        store.count = 5;

        expect(count.value).toBe(5);

        store.increment();

        expect(store.count).toBe(6);
    });

    it('keeps computed getters read-only', () => {
        const count = ref(2);
        const doubled = computed(() => count.value * 2);
        const store = createStore({ count, doubled });

        expect(store.doubled).toBe(4);

        expect(Object.getOwnPropertyDescriptor(store, 'doubled')?.set === undefined).toBe(true);
        expect(() => {
            (store as { doubled: number }).doubled = 99;
        }).toThrow(TypeError);
        expect(store.doubled).toBe(4);
    });

    it('unwraps shallow refs and copies plain functions', () => {
        const editor = shallowRef<{ id: number } | null>(null);
        const setEditor = (value: { id: number } | null) => {
            editor.value = value;
        };
        const store = createStore({ editor, setEditor });

        expect(store.editor).toBeNull();

        store.setEditor({ id: 1 });

        expect(store.editor).toEqual({ id: 1 });
    });
});
