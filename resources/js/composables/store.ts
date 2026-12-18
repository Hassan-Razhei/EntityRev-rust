// ─── Pinia-free store helper ────────────────────────────────────────────────
// The reference app exposes setup stores through pinia, which unwraps every
// returned ref. Components therefore read and write `store.content` directly.
// createStore reproduces that surface with plain property accessors.

import { isReadonly, isRef, type Ref } from 'vue';

type Unwrapped<T> = T extends Ref<infer V> ? V : T;

/** The public shape of a store definition: refs unwrapped, everything else as-is. */
export type StoreState<T extends Record<string, unknown>> = {
    [K in keyof T]: Unwrapped<T[K]>;
};

/** Whether a ref (or computed) exposes a writable `value` setter. */
function hasValueSetter(target: object): boolean {
    // Computed refs expose a setter that only warns; they must stay getter-only.
    if (isReadonly(target)) {
        return false;
    }

    let current: object | null = target;

    while (current) {
        const descriptor = Object.getOwnPropertyDescriptor(current, 'value');

        if (descriptor) {
            return typeof descriptor.set === 'function';
        }

        current = Object.getPrototypeOf(current) as object | null;
    }

    return false;
}

/**
 * Build a store object whose properties read and write the refs of `definition`.
 *
 * Read-only computed values become getter-only properties, exactly like the
 * pinia getters they replace.
 */
export function createStore<T extends Record<string, unknown>>(definition: T): StoreState<T> {
    const store: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(definition)) {
        if (isRef(value)) {
            Object.defineProperty(store, key, {
                enumerable: true,
                configurable: true,
                get: () => value.value,
                ...(hasValueSetter(value)
                    ? {
                          set: (next: unknown) => {
                              value.value = next;
                          },
                      }
                    : {}),
            });
        } else {
            store[key] = value;
        }
    }

    return store as StoreState<T>;
}
