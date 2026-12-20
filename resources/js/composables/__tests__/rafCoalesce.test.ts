import { describe, expect, it, vi } from 'vite-plus/test';

import { createRafCoalescer } from '../rafCoalesce';

describe('createRafCoalescer', () => {
    it('runs once per frame with the latest arguments', () => {
        const scheduled: FrameRequestCallback[] = [];
        const request = vi.fn((callback: FrameRequestCallback) => {
            scheduled.push(callback);

            return 7;
        });
        const cancel = vi.fn();
        const calls: number[] = [];
        const coalescer = createRafCoalescer<[number]>(
            (value) => {
                calls.push(value);
            },
            { request, cancel },
        );

        coalescer.schedule(1);
        coalescer.schedule(2);

        expect(request).toHaveBeenCalledTimes(1);
        expect(calls).toEqual([]);

        scheduled[0]?.(0);

        expect(calls).toEqual([2]);
        expect(cancel).not.toHaveBeenCalled();
    });

    it('cancels pending work without invoking the callback', () => {
        const scheduled: FrameRequestCallback[] = [];
        const request = vi.fn((callback: FrameRequestCallback) => {
            scheduled.push(callback);

            return 7;
        });
        const cancel = vi.fn();
        const callback = vi.fn();
        const coalescer = createRafCoalescer(callback, { request, cancel });

        coalescer.schedule();
        coalescer.cancel();

        expect(cancel).toHaveBeenCalledWith(7);
        scheduled[0]?.(0);
        expect(callback).not.toHaveBeenCalled();
    });

    it('schedules a fresh frame after the previous one ran', () => {
        const scheduled: FrameRequestCallback[] = [];
        let nextId = 0;
        const request = vi.fn((callback: FrameRequestCallback) => {
            scheduled.push(callback);
            nextId += 1;

            return nextId;
        });
        const cancel = vi.fn();
        const calls: string[] = [];
        const coalescer = createRafCoalescer<[string]>((value) => calls.push(value), { request, cancel });

        coalescer.schedule('first');
        scheduled[0]?.(0);
        coalescer.schedule('second');
        scheduled[1]?.(0);

        expect(request).toHaveBeenCalledTimes(2);
        expect(calls).toEqual(['first', 'second']);
    });

    it('does nothing when cancelling with no pending frame', () => {
        const cancel = vi.fn();
        const coalescer = createRafCoalescer(vi.fn(), {
            request: vi.fn(() => 1),
            cancel,
        });

        coalescer.cancel();

        expect(cancel).not.toHaveBeenCalled();
    });
});
