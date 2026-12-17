// ─── Reader search highlighting ───────────────────────────────────────────
// Escape a snippet and wrap query matches in a safe <mark>. The query is never
// interpolated into the HTML and never used as a raw regular expression.

export const MAX_SEARCH_HIGHLIGHT_QUERY_LENGTH = 120;

export function escapeHtml(value: string | null | undefined): string {
    return String(value ?? '').replace(/[&<>"']/g, (character) => {
        switch (character) {
            case '&':
                return '&amp;';
            case '<':
                return '&lt;';
            case '>':
                return '&gt;';
            case '"':
                return '&quot;';
            default:
                return '&#39;';
        }
    });
}

export function escapeRegExp(value: string | null | undefined): string {
    return String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightSnippet(snippet: string, query: string, markClass = ''): string {
    const safeSnippet = escapeHtml(snippet);
    const safeQuery = String(query ?? '')
        .trim()
        .slice(0, MAX_SEARCH_HIGHLIGHT_QUERY_LENGTH);

    if (!safeQuery) {
        return safeSnippet;
    }

    const pattern = new RegExp(escapeRegExp(safeQuery), 'gi');

    return safeSnippet.replace(pattern, (match) => `<mark class="px-0.5 rounded ${markClass}">${match}</mark>`);
}
