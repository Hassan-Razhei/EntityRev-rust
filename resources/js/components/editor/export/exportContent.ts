// ─── Export content ──────────────────────────────────────────────────────
// Turns one editor snapshot into the file the export dialog downloads. HTML
// and JSON can drop footnotes or images; text is the editor's plain text.

import type { EditorSnapshot } from '../../../composables/editorStore';
import { splitFootnoteBodies } from '../footnotes/footnoteJson';
import { EXPORT_FORMATS, EXPORT_FORMAT_META, type ExportFormat } from './exportFormats';

export interface ExportOptions {
    includeFootnotes: boolean;
    includeImages: boolean;
}

export interface ExportResult {
    content: string;
    extension: string;
    mime: string;
}

function parseHtml(html: string): Document | null {
    if (typeof DOMParser === 'undefined') {
        return null;
    }

    return new DOMParser().parseFromString(html, 'text/html');
}

function withoutImages(html: string): string {
    const document = parseHtml(html);

    if (!document) {
        return html;
    }

    document.querySelectorAll('img, [data-file-attachment]').forEach((element) => element.remove());

    return document.body.innerHTML;
}

function withoutFootnotes(html: string): string {
    const document = parseHtml(html);

    if (!document) {
        return html;
    }

    document.querySelectorAll('[data-footnote], .scientific-footnote').forEach((element) => element.remove());

    return document.body.innerHTML;
}

/** Build the exported file content for a format and its options. */
export function buildExport(snapshot: EditorSnapshot, format: ExportFormat, options: ExportOptions): ExportResult {
    const meta = EXPORT_FORMAT_META[format];

    if (format === EXPORT_FORMATS.JSON) {
        const json = options.includeFootnotes ? snapshot.json : splitFootnoteBodies(snapshot.json).json;

        return { content: JSON.stringify(json ?? {}, null, 2), ...meta };
    }

    if (format === EXPORT_FORMATS.TEXT) {
        return { content: snapshot.text, ...meta };
    }

    let html = snapshot.html;

    if (!options.includeImages) {
        html = withoutImages(html);
    }

    if (!options.includeFootnotes) {
        html = withoutFootnotes(html);
    }

    return { content: html, ...meta };
}

/** Trigger a browser download for generated content. */
export function downloadExport(result: ExportResult, baseName: string): void {
    const fileName = `${baseName || 'document'}.${result.extension}`;
    const blob = new Blob([result.content], { type: result.mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    requestAnimationFrame(() => URL.revokeObjectURL(url));
}
