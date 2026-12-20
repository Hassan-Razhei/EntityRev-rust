// ─── Studio HTTP client ─────────────────────────────────────────────────────
// fetch-based replacement for the reference app's axios client. Inertia URLs
// are literal paths; the session cookie and XSRF-TOKEN cookie are sent along.

/** Options accepted by requestJson. */
export interface RequestJsonOptions {
    method?: string;
    body?: unknown;
    keepalive?: boolean;
    signal?: AbortSignal | undefined;
}

/** The current XSRF token from the XSRF-TOKEN cookie, if any. */
export function xsrfToken(): string | null {
    if (typeof document === 'undefined') {
        return null;
    }

    const cookie = document.cookie.split('; ').find((row) => row.startsWith('XSRF-TOKEN='));

    if (!cookie) {
        return null;
    }

    try {
        return decodeURIComponent(cookie.slice('XSRF-TOKEN='.length));
    } catch {
        return null;
    }
}

function messageFromPayload(payload: unknown): string | null {
    if (typeof payload === 'string') {
        return payload || null;
    }

    if (payload && typeof payload === 'object') {
        const message = (payload as { message?: unknown }).message;

        if (typeof message === 'string' && message) {
            return message;
        }
    }

    return null;
}

/** A failed studio request, carrying the HTTP status and parsed body. */
export class StudioApiError extends Error {
    readonly status: number;
    readonly payload: unknown;

    constructor(status: number, payload: unknown) {
        super(messageFromPayload(payload) ?? `تعذر إكمال الطلب (HTTP ${status}).`);
        this.name = 'StudioApiError';
        this.status = status;
        this.payload = payload;
    }
}

/** Send a JSON request to the app and return its parsed body. */
export async function requestJson<T>(url: string, options: RequestJsonOptions = {}): Promise<T> {
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };

    if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    const token = xsrfToken();

    if (token) {
        headers['X-XSRF-TOKEN'] = token;
    }

    const init: RequestInit = {
        method: options.method ?? 'GET',
        headers,
        credentials: 'same-origin',
        keepalive: options.keepalive === true,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
    };

    if (options.signal) {
        init.signal = options.signal;
    }

    const response = await fetch(url, init);
    const data = response.status === 204 ? null : await response.json().catch(() => null);

    if (!response.ok) {
        throw new StudioApiError(response.status, data ?? { message: 'تعذر إكمال الطلب.' });
    }

    return data as T;
}

/** A readable message for a failed request, flattening validation errors. */
export function failureMessage(error: unknown): string {
    const payload = error instanceof StudioApiError ? error.payload : error;

    if (payload && typeof payload === 'object') {
        const errors = (payload as { errors?: Record<string, unknown> }).errors;

        if (errors && typeof errors === 'object') {
            const messages = Object.values(errors)
                .flatMap((value) => (Array.isArray(value) ? value : [value]))
                .filter((value): value is string => typeof value === 'string');

            if (messages.length > 0) {
                return messages.join(' ');
            }
        }
    }

    const message = messageFromPayload(payload);

    if (message) {
        return message;
    }

    if (error instanceof Error && error.message) {
        return error.message;
    }

    return 'تعذر إكمال الطلب.';
}
