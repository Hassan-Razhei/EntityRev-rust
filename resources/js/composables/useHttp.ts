// ─── Shared JSON request helpers ────────────────────────────────────────────
// Same-origin JSON requests with the session's CSRF token. Feature modules
// (`systemApi`, the table attach modal) share this one implementation.

/** The current CSRF token from the XSRF-TOKEN cookie. */
export function csrfToken(): string {
    if (typeof document === 'undefined') {
        return '';
    }

    const cookie = document.cookie.split('; ').find((row) => row.startsWith('XSRF-TOKEN='));

    if (!cookie) {
        return '';
    }

    try {
        return decodeURIComponent(cookie.slice('XSRF-TOKEN='.length));
    } catch {
        return '';
    }
}

/** Send a JSON request to the app and return its parsed body. */
export async function request<T>(url: string, method: string, body?: unknown): Promise<T> {
    const response = await fetch(url, {
        method,
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-XSRF-TOKEN': csrfToken(),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = response.status === 204 ? null : await response.json().catch(() => null);

    if (!response.ok) {
        throw data ?? { message: 'تعذر إكمال الطلب.' };
    }

    return data as T;
}

/** A readable message for a failed request, flattening validation errors. */
export function failureMessage(reason: unknown): string {
    if (reason && typeof reason === 'object') {
        const errors = (reason as { errors?: Record<string, string[]> }).errors;
        if (errors) return Object.values(errors).flat().join(' ');
        const message = (reason as { message?: string }).message;
        if (message) return message;
    }

    return 'تعذر إكمال الطلب.';
}
