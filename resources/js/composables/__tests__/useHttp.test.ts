// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { csrfToken, failureMessage, request } from '../useHttp';

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    document.cookie = 'XSRF-TOKEN=csrf%20token';
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

describe('useHttp', () => {
    it('reads and decodes the XSRF-TOKEN cookie', () => {
        expect(csrfToken()).toBe('csrf token');

        document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
        expect(csrfToken()).toBe('');
    });

    it('returns an empty token for missing, malformed and SSR cookies', () => {
        document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
        expect(csrfToken()).toBe('');

        document.cookie = 'XSRF-TOKEN=a=b%20c';
        expect(csrfToken()).toBe('a=b c');

        document.cookie = 'XSRF-TOKEN=%E0%A4%A';
        expect(csrfToken()).toBe('');

        vi.stubGlobal('document', undefined);
        expect(csrfToken()).toBe('');
        vi.unstubAllGlobals();
    });

    it('sends JSON with the CSRF header and returns the parsed body', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, message: 'تم' }));

        await expect(request('/collections/collection-1/entities', 'POST', { entity_type: 'book' })).resolves.toEqual({
            success: true,
            message: 'تم',
        });
        expect(fetchMock).toHaveBeenCalledWith('/collections/collection-1/entities', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-XSRF-TOKEN': 'csrf token',
            },
            body: JSON.stringify({ entity_type: 'book' }),
        });
    });

    it('returns null for 204 responses and omits the body when undefined', async () => {
        fetchMock.mockResolvedValueOnce({
            ok: true,
            status: 204,
            json: async () => null,
        } as unknown as Response);

        await expect(request('/api/thing', 'DELETE')).resolves.toBeNull();
        expect(fetchMock).toHaveBeenCalledWith(
            '/api/thing',
            expect.objectContaining({
                method: 'DELETE',
                body: undefined,
            }),
        );
    });

    it('throws the JSON error payload when the response is not ok', async () => {
        fetchMock.mockResolvedValueOnce(
            jsonResponse(
                { message: 'الكيان المحدد غير موجود.', errors: { entity_id: ['الكيان المحدد غير موجود.'] } },
                false,
                422,
            ),
        );

        await expect(request('/series/series-1/entities', 'POST', {})).rejects.toEqual({
            message: 'الكيان المحدد غير موجود.',
            errors: { entity_id: ['الكيان المحدد غير موجود.'] },
        });
    });

    it('flattens validation errors and falls back to a readable message', () => {
        expect(
            failureMessage({
                errors: { entity_id: ['الكيان غير موجود.'], entity_type: ['النوع غير صالح.'] },
            }),
        ).toBe('الكيان غير موجود. النوع غير صالح.');
        expect(failureMessage({ message: 'خطأ مباشر' })).toBe('خطأ مباشر');
        expect(failureMessage('boom')).toBe('تعذر إكمال الطلب.');
    });
});
