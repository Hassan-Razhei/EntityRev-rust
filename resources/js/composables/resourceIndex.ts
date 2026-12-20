// ─── Resource index helpers ─────────────────────────────────────────────────
// Shared types and safe label formatting for the server-paginated CRUD index
// pages. Paginator labels arrive as HTML from the framework; they are reduced
// to plain text before rendering so page templates never need `v-html`.

export interface PaginatorLink {
    url: string | null;
    label: string;
    active: boolean;
}

export interface Paginator<T> {
    data: T[];
    links: PaginatorLink[];
    total: number;
}

const ENTITIES: Record<string, string> = {
    '&laquo;': '«',
    '&raquo;': '»',
    '&amp;': '&',
    '&nbsp;': ' ',
    '&#039;': "'",
    '&quot;': '"',
};

/** Turn a framework paginator label into a safe, readable Arabic label. */
export function paginatorLabel(raw: string): string {
    const text = raw
        .replace(/<[^>]*>/g, '')
        .replace(/&(?:laquo|raquo|amp|nbsp|#039|quot);/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? entity)
        .replace(/\s+/g, ' ')
        .trim();
    const normalized = text.toLowerCase();

    if (normalized.includes('previous') || normalized === '«' || normalized === '‹') {
        return 'السابق';
    }

    if (normalized.includes('next') || normalized === '»' || normalized === '›') {
        return 'التالي';
    }

    return text;
}

export interface IndexColumn {
    key: string;
    label: string;
    headerClass?: string;
    cellClass?: string;
}
