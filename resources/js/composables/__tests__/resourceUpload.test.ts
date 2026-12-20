// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import {
    IMAGE_UPLOAD_RULES,
    uploadResourceFile,
    validateResourceFile,
} from '../resourceUpload';

class FakeXHR {
    static instances: FakeXHR[] = [];

    method = '';
    url = '';
    withCredentials = false;
    headers: Record<string, string> = {};
    body: FormData | null = null;
    status = 0;
    responseText = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
    aborted = false;

    constructor() {
        FakeXHR.instances.push(this);
    }

    open(method: string, url: string, async?: boolean) {
        this.method = method;
        this.url = url;

        return async;
    }

    setRequestHeader(key: string, value: string) {
        this.headers[key] = value;
    }

    send(body: FormData) {
        this.body = body;
    }

    abort() {
        this.aborted = true;
        this.onabort?.();
    }

    progress(loaded: number, total: number) {
        this.upload.onprogress?.({ lengthComputable: true, loaded, total } as ProgressEvent);
    }

    respond(status: number, payload: unknown) {
        this.status = status;
        this.responseText = JSON.stringify(payload);
        this.onload?.();
    }
}

const file = (name: string, type: string, size = 100): File => {
    const value = new File(['x'], name, { type });
    Object.defineProperty(value, 'size', { value: size });

    return value;
};

afterEach(() => {
    FakeXHR.instances = [];
    vi.unstubAllGlobals();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

describe('validateResourceFile', () => {
    it('accepts allowed files and rejects missing, oversized and wrong-type files', () => {
        expect(validateResourceFile(null, IMAGE_UPLOAD_RULES)).toBe('لم يتم اختيار ملف.');
        expect(validateResourceFile(file('x.png', 'image/png'), IMAGE_UPLOAD_RULES)).toBeNull();
        expect(validateResourceFile(file('x.pdf', 'application/pdf'), IMAGE_UPLOAD_RULES)).toBe(
            'نوع الملف غير مدعوم.',
        );
        expect(validateResourceFile(file('x.png', 'image/png', 2049 * 1024), IMAGE_UPLOAD_RULES)).toContain(
            '2 ميجابايت',
        );
        expect(validateResourceFile(file('unknown', ''), IMAGE_UPLOAD_RULES)).toBeNull();
    });
});

describe('uploadResourceFile', () => {
    it('uploads a file with CSRF headers and reports progress and the stored payload', async () => {
        vi.stubGlobal('XMLHttpRequest', FakeXHR);
        document.cookie = 'XSRF-TOKEN=csrf%20token';
        const percent = vi.fn();
        const promise = uploadResourceFile('/uploads/covers', file('cover.png', 'image/png'), {
            onProgress: percent,
        });
        const xhr = FakeXHR.instances[0]!;

        expect(xhr.method).toBe('POST');
        expect(xhr.url).toBe('/uploads/covers');
        expect(xhr.withCredentials).toBe(true);
        expect(xhr.headers).toEqual({
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': 'csrf token',
        });
        expect(xhr.body?.get('file')).toBeInstanceOf(File);

        xhr.progress(50, 100);
        expect(percent).toHaveBeenCalledWith(50);

        xhr.respond(200, {
            url: '/storage/covers/random.png',
            path: 'covers/random.png',
            mime: 'image/png',
            size: 100,
            name: 'cover.png',
        });

        await expect(promise).resolves.toEqual({
            url: '/storage/covers/random.png',
            path: 'covers/random.png',
            mime: 'image/png',
            size: 100,
            name: 'cover.png',
        });
        expect(percent).toHaveBeenLastCalledWith(100);
    });

    it('rejects with the server validation message and network errors', async () => {
        vi.stubGlobal('XMLHttpRequest', FakeXHR);

        const validation = uploadResourceFile('/uploads/covers', file('cover.png', 'image/png'));
        FakeXHR.instances[0]!.respond(422, { message: 'الملف كبير جداً', errors: { file: ['الملف كبير جداً'] } });
        await expect(validation).rejects.toThrow('الملف كبير جداً');

        const network = uploadResourceFile('/uploads/covers', file('cover.png', 'image/png'));
        FakeXHR.instances[1]!.onerror?.();
        await expect(network).rejects.toThrow('تعذر الاتصال بالخادم');
    });

    it('aborts when the signal is already aborted and reports cancellation', async () => {
        vi.stubGlobal('XMLHttpRequest', FakeXHR);
        const controller = new AbortController();
        controller.abort();

        await expect(
            uploadResourceFile('/uploads/covers', file('cover.png', 'image/png'), { signal: controller.signal }),
        ).rejects.toThrow('تم إلغاء رفع الملف.');
        expect(FakeXHR.instances[0]!.aborted).toBe(true);
    });
});
