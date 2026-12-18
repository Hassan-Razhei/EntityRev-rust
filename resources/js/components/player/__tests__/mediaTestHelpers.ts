import { vi } from 'vite-plus/test';

/** Give a happy-dom media element the metadata and seekable range the player expects. */
export function prepareMediaElement(element: HTMLMediaElement, duration = 120): HTMLMediaElement {
    Object.defineProperty(element, 'duration', { configurable: true, value: duration });
    Object.defineProperty(element, 'readyState', { configurable: true, value: 4 });
    Object.defineProperty(element, 'seekable', {
        configurable: true,
        value: { length: 1, start: () => 0, end: () => duration },
    });
    Object.defineProperty(element, 'buffered', {
        configurable: true,
        value: { length: 0, end: () => 0 },
    });

    element.dispatchEvent(new Event('loadedmetadata'));

    return element;
}

/** A deterministic clock for the 250ms timeupdate throttle. */
export function createClock() {
    let value = Date.now();

    vi.spyOn(Date, 'now').mockImplementation(() => value);

    return {
        advance(milliseconds = 300) {
            value += milliseconds;
        },
        set(next: number) {
            value = next;
        },
        now: () => value,
    };
}

export function dispatchTimeUpdate(element: HTMLMediaElement, time: number): void {
    element.currentTime = time;
    element.dispatchEvent(new Event('timeupdate'));
}
