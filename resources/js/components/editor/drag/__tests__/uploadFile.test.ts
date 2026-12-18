import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { MAX_UPLOAD_BYTES, uploadFile, validateUploadFile } from '../uploadFile';

const file = (name: string, type: string, size = 100): File => {
    const value = new File(['x'], name, { type });
    Object.defineProperty(value, 'size', { value: size });

    return value;
};

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

describe('uploadFile', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('uploads an allowed file and returns the server payload', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            jsonResponse({
                url: '/storage/uploads/1/x.png',
                name: 'x.png',
                mime: 'image/png',
                size: 100,
                path: 'uploads/1/x.png',
            }),
        );
        vi.stubGlobal('fetch', fetchMock);

        const result = await uploadFile(file('x.png', 'image/png'));

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith(
            '/studio/uploads',
            expect.objectContaining({ method: 'POST', credentials: 'same-origin', body: expect.any(FormData) }),
        );
        expect(result.url).toBe('/storage/uploads/1/x.png');
    });

    it('rejects disallowed types without calling the server', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        await expect(uploadFile(file('x.exe', 'application/x-msdownload'))).rejects.toThrow('نوع الملف غير مدعوم');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects files over the size cap', () => {
        expect(validateUploadFile(file('x.png', 'image/png', MAX_UPLOAD_BYTES + 1))).toContain('10 ميجابايت');
        expect(validateUploadFile(file('x.png', 'image/png', MAX_UPLOAD_BYTES))).toBeNull();
    });

    it('reports a missing file', () => {
        expect(validateUploadFile(null)).toBe('لم يتم اختيار ملف.');
    });

    it('surfaces the server message when the upload fails', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: 'الملف كبير جداً' }, false, 422)));

        await expect(uploadFile(file('x.png', 'image/png'))).rejects.toThrow('الملف كبير جداً');
    });
});
