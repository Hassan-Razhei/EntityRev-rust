// ─── Studio uploads ──────────────────────────────────────────────────────
// Reference uploadFile.js, rebuilt on fetch: the Rust studio API is same-
// origin and JSON/FormData based, so axios and ziggy are not needed.

import { StudioApiError, xsrfToken } from '../../../composables/studioApi';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ALLOWED_UPLOAD_TYPES = [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

/** The upload endpoint's response body. */
export interface UploadedFile {
    url: string;
    path: string;
    mime: string | null;
    size: number;
    name: string;
}

/** Return an Arabic validation message, or null when the file is accepted. */
export function validateUploadFile(file: File | null | undefined): string | null {
    if (!file) {
        return 'لم يتم اختيار ملف.';
    }

    if (file.size > MAX_UPLOAD_BYTES) {
        return 'حجم الملف يتجاوز الحد المسموح (10 ميجابايت).';
    }

    if (!ALLOWED_UPLOAD_TYPES.includes(file.type)) {
        return 'نوع الملف غير مدعوم. المسموح: صور، PDF، DOCX.';
    }

    return null;
}

/** Upload one attachment to POST /studio/uploads and return its stored location. */
export async function uploadFile(file: File): Promise<UploadedFile> {
    const validationError = validateUploadFile(file);

    if (validationError) {
        throw new Error(validationError);
    }

    const formData = new FormData();
    formData.append('file', file);

    const headers: Record<string, string> = {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };

    const token = xsrfToken();

    if (token) {
        headers['X-XSRF-TOKEN'] = token;
    }

    const response = await fetch('/studio/uploads', {
        method: 'POST',
        headers,
        body: formData,
        credentials: 'same-origin',
    });
    const data: unknown = await response.json().catch(() => null);

    if (!response.ok) {
        throw new StudioApiError(response.status, data ?? { message: 'تعذر رفع الملف.' });
    }

    return data as UploadedFile;
}
