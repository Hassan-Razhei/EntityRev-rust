// ─── Animation-frame coalescing ───────────────────────────────────────────
// Coalesce repeated calls into one animation frame; later calls update the
// arguments passed to the frame callback.

export interface RafCoalescer<T extends unknown[]> {
    schedule: (...args: T) => void;
    cancel: () => void;
}

export interface RafOptions {
    request?: (callback: FrameRequestCallback) => number;
    cancel?: (id: number) => void;
}

export function createRafCoalescer<T extends unknown[]>(
    callback: (...args: T) => void,
    { request, cancel }: RafOptions = {},
): RafCoalescer<T> {
    const requestFrame = request ?? ((frameCallback: FrameRequestCallback) => requestAnimationFrame(frameCallback));
    const cancelFrame = cancel ?? ((id: number) => cancelAnimationFrame(id));

    let frame: number | null = null;
    let pendingArgs: T | null = null;

    const schedule = (...args: T): void => {
        pendingArgs = args;

        if (frame !== null) {
            return;
        }

        frame = requestFrame(() => {
            frame = null;
            const argsToPass = pendingArgs;
            pendingArgs = null;

            if (argsToPass) {
                callback(...argsToPass);
            }
        });
    };

    const cancelPending = (): void => {
        if (frame !== null) {
            cancelFrame(frame);
            frame = null;
        }

        pendingArgs = null;
    };

    return { schedule, cancel: cancelPending };
}
