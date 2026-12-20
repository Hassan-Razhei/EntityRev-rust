// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { failureMessage, requestJson, StudioApiError, xsrfToken } from '../studioApi';

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

const expireCookie = () => {
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expireCookie();
    document.cookie = 'other=value';
});

afterEach(() => {
    expireCookie();
    document.cookie = 'other=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    vi.unstubAllGlobals();
});

describe('xsrfToken', () => {
    it('returns the decoded XSRF-TOKEN cookie and preserves equals signs', () => {
        expect(xsrfToken()).toBeNull();

        document.cookie = 'XSRF-TOKEN=token%20abc';
        expect(xsrfToken()).toBe('token abc');

        expireCookie();
        document.cookie = 'XSRF-TOKEN=a=b%20c';
        expect(xsrfToken()).toBe('a=b c');
    });

    it('returns null for malformed or missing cookies and SSR', () => {
        document.cookie = 'XSRF-TOKEN=%E0%A4%A';
        expect(xsrfToken()).toBeNull();

        vi.stubGlobal('document', undefined);
        expect(xsrfToken()).toBeNull();
        vi.unstubAllGlobals();
    });
});

describe('requestJson', () => {
    it('sends a GET request without a body and includes the XSRF header when present', async () => {
        document.cookie = 'XSRF-TOKEN=csrf-token';
        fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));

        await expect(requestJson('/api/thing')).resolves.toEqual({ ok: true });

        expect(fetchMock).toHaveBeenCalledWith('/api/thing', {
            method: 'GET',
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'X-XSRF-TOKEN': 'csrf-token',
            },
            credentials: 'same-origin',
            keepalive: false,
            body: undefined,
        });
    });

    it('serializes a JSON body, forwards keepalive and signal, and adds Content-Type', async () => {
        const controller = new AbortController();

        fetchMock.mockResolvedValueOnce(jsonResponse({ saved: true }));

        await expect(
            requestJson('/api/studio/save', {
                method: 'POST',
                body: { title: 'فصل' },
                keepalive: true,
                signal: controller.signal,
            }),
        ).resolves.toEqual({ saved: true });

        expect(fetchMock).toHaveBeenCalledWith('/api/studio/save', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'Content-Type': 'application/json',
            },
            credentials: 'same-origin',
            keepalive: true,
            body: JSON.stringify({ title: 'فصل' }),
            signal: controller.signal,
        });
    });

    it('returns null for 204 and non-JSON success responses', async () => {
        const json = vi.fn();
        fetchMock.mockResolvedValueOnce({ ok: true, status: 204, json } as unknown as Response);

        await expect(requestJson('/api/delete', { method: 'DELETE' })).resolves.toBeNull();
        expect(json).not.toHaveBeenCalled();

        fetchMock.mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => {
                throw new Error('not json');
            },
        } as unknown as Response);

        await expect(requestJson('/api/text')).resolves.toBeNull();
    });

    it('throws StudioApiError with the JSON payload for failed responses', async () => {
        const payload = { message: 'العنوان مطلوب', errors: { title: ['العنوان مطلوب'] } };
        fetchMock.mockResolvedValueOnce(jsonResponse(payload, false, 422));

        try {
            await requestJson('/api/thing', { method: 'POST', body: {} });
            expect.unreachable('requestJson should reject');
        } catch (error) {
            expect(error).toBeInstanceOf(StudioApiError);
            expect(error).toMatchObject({
                name: 'StudioApiError',
                message: 'العنوان مطلوب',
                status: 422,
                payload,
            });
        }
    });

    it('uses a readable fallback payload when an error response is not JSON', async () => {
        fetchMock.mockResolvedValueOnce({
            ok: false,
            status: 500,
            json: async () => {
                throw new Error('not json');
            },
        } as unknown as Response);

        await expect(requestJson('/api/thing')).rejects.toMatchObject({
            name: 'StudioApiError',
            status: 500,
            payload: { message: 'تعذر إكمال الطلب.' },
            message: 'تعذر إكمال الطلب.',
        });
    });

    it('propagates network failures unchanged', async () => {
        const networkError = new Error('network down');
        fetchMock.mockRejectedValueOnce(networkError);

        await expect(requestJson('/api/thing')).rejects.toBe(networkError);
    });
});

describe('StudioApiError and failureMessage', () => {
    it('derives readable messages for string and object payloads', () => {
        expect(new StudioApiError(500, 'خطأ نصي')).toMatchObject({
            message: 'خطأ نصي',
            status: 500,
            payload: 'خطأ نصي',
        });
        expect(new StudioApiError(422, {})).toMatchObject({ message: 'تعذر إكمال الطلب (HTTP 422).' });
        expect(failureMessage(new StudioApiError(422, 'خطأ'))).toBe('خطأ');
    });

    it('flattens validation errors and falls back for unknown failures', () => {
        expect(
            failureMessage({
                errors: {
                    title: ['العنوان مطلوب'],
                    slug: 'الرابط مطلوب',
                },
            }),
        ).toBe('العنوان مطلوب الرابط مطلوب');

        expect(failureMessage({ message: 'فشل مباشر' })).toBe('فشل مباشر');
        expect(failureMessage(new Error('انقطع الاتصال'))).toBe('انقطع الاتصال');
        expect(failureMessage(null)).toBe('تعذر إكمال الطلب.');
        expect(failureMessage(undefined)).toBe('تعذر إكمال الطلب.');
    });
});
