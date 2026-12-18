// ─── Export formats ───────────────────────────────────────────────────────
// The formats the export dialog can produce from the editor snapshot. The
// reference constants only named PDF/Word; the Rust editor exports the
// client-side representations it actually owns.

export const EXPORT_FORMATS = {
    HTML: 'html',
    JSON: 'json',
    TEXT: 'text',
} as const;

export type ExportFormat = (typeof EXPORT_FORMATS)[keyof typeof EXPORT_FORMATS];

export const EXPORT_FORMAT_LABELS: Record<ExportFormat, string> = {
    [EXPORT_FORMATS.HTML]: 'HTML',
    [EXPORT_FORMATS.JSON]: 'JSON',
    [EXPORT_FORMATS.TEXT]: 'نص عادي',
};

export const EXPORT_FORMAT_META: Record<ExportFormat, { extension: string; mime: string }> = {
    [EXPORT_FORMATS.HTML]: { extension: 'html', mime: 'text/html;charset=utf-8' },
    [EXPORT_FORMATS.JSON]: { extension: 'json', mime: 'application/json;charset=utf-8' },
    [EXPORT_FORMATS.TEXT]: { extension: 'txt', mime: 'text/plain;charset=utf-8' },
};
