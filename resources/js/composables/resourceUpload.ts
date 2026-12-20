// ─── Entity asset uploads ──────────────────────────────────────────────────
// Shared XMLHttpRequest upload helper for CRUD forms: unlike fetch, XHR
// reports upload progress and exposes the session CSRF token from useHttp.

import { csrfToken, failureMessage } from './useHttp';

export interface UploadedResource {
    url: string;
    path: string;
    mime: string | null;
    size: number;
    name: string;
}

export interface ResourceUploadOptions {
    onProgress?: (percentage: number) => void;
    signal?: AbortSignal;
}

export interface ResourceUploadRules {
    maxKilobytes: number;
    allowedMimeTypes: readonly string[];
}

export const IMAGE_UPLOAD_RULES = {
    accept: 'image/*',
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'],
    maxKilobytes: 2048,
} as const;

export const PDF_UPLOAD_RULES = {
    accept: '.pdf,application/pdf',
    allowedMimeTypes: ['application/pdf'],
    maxKilobytes: 51200,
} as const;

export const AUDIO_UPLOAD_RULES = {
    accept: '.mp3,.wav,audio/mpeg,audio/wav,audio/x-wav',
    allowedMimeTypes: ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav'],
    maxKilobytes: 51200,
} as const;

export const VIDEO_UPLOAD_RULES = {
    accept: '.mp4,.mov,.avi,video/mp4,video/quicktime,video/x-msvideo',
    allowedMimeTypes: ['video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/avi'],
    maxKilobytes: 102400,
} as const;

/** Return an Arabic client-side validation message, or null when the file can be uploaded. */
export function validateResourceFile(file: File | null | undefined, rules: ResourceUploadRules): string | null {
    if (!file) {
        return 'لم يتم اختيار ملف.';
    }

    const maxBytes = rules.maxKilobytes * 1024;

    if (file.size > maxBytes) {
        const limit =
            rules.maxKilobytes >= 1024
                ? `${Math.round(rules.maxKilobytes / 1024)} ميجابايت`
                : `${rules.maxKilobytes} كيلوبايت`;

        return `حجم الملف يتجاوز الحد المسموح (${limit}).`;
    }

    // Some browsers do not report a MIME type for uncommon extensions; let the server decide.
    if (file.type && rules.allowedMimeTypes.length > 0 && !matchesMimeType(file.type, rules.allowedMimeTypes)) {
        return 'نوع الملف غير مدعوم.';
    }

    return null;
}

function matchesMimeType(type: string, allowed: readonly string[]): boolean {
    const normalized = type.toLowerCase();

    return allowed.some((candidate) => {
        const value = candidate.toLowerCase();

        if (value.endsWith('/*')) {
            return normalized.startsWith(value.slice(0, -1));
        }

        return normalized === value;
    });
}

/** Upload one file to an entity asset endpoint and return its stored location. */
export function uploadResourceFile(
    url: string,
    file: File,
    options: ResourceUploadOptions = {},
): Promise<UploadedResource> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url, true);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');

        const token = csrfToken();

        if (token) {
            xhr.setRequestHeader('X-XSRF-TOKEN', token);
        }

        xhr.upload.onprogress = (event) => {
            if (event.lengthComputable && event.total > 0) {
                options.onProgress?.(Math.round((event.loaded / event.total) * 100));
            }
        };

        xhr.onload = () => {
            let payload: unknown = null;

            try {
                payload = xhr.responseText ? JSON.parse(xhr.responseText) : null;
            } catch {
                payload = null;
            }

            if (xhr.status >= 200 && xhr.status < 300 && isUploadedResource(payload)) {
                options.onProgress?.(100);
                resolve(payload);

                return;
            }

            reject(new Error(failureMessage(payload ?? { message: 'تعذر رفع الملف.' })));
        };

        xhr.onerror = () => reject(new Error('تعذر الاتصال بالخادم أثناء رفع الملف.'));
        xhr.onabort = () => reject(Object.assign(new Error('تم إلغاء رفع الملف.'), { aborted: true }));

        const abort = () => xhr.abort();

        if (options.signal) {
            if (options.signal.aborted) {
                abort();

                return;
            }

            options.signal.addEventListener('abort', abort, { once: true });
        }

        const formData = new FormData();
        formData.append('file', file);
        xhr.send(formData);
    });
}

function isUploadedResource(value: unknown): value is UploadedResource {
    return (
        typeof value === 'object' &&
        value !== null &&
        typeof (value as { path?: unknown }).path === 'string' &&
        typeof (value as { url?: unknown }).url === 'string'
    );
}
