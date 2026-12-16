// ─── System endpoints ───────────────────────────────────────────────────────
// Shared client for the whitelisted system command and file browser endpoints
// under /api/system in src/http/handlers/system.rs.

/** What a whitelisted system command returns. */
export interface CommandOutput {
    command: string;
    label: string;
    output: string;
}

/** The current CSRF token from the XSRF-TOKEN cookie. */
export function csrfToken(): string {
    return decodeURIComponent(
        document.cookie
            .split('; ')
            .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
            ?.split('=')
            .slice(1)
            .join('=') ?? '',
    );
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
