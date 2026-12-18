import { describe, expect, it } from 'vite-plus/test';

import { MAX_SEARCH_HIGHLIGHT_QUERY_LENGTH, escapeHtml, escapeRegExp, highlightSnippet } from '../readerSearch';

describe('reader search highlighting', () => {
    it('escapes every HTML-significant character', () => {
        expect(escapeHtml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
        expect(escapeHtml(null)).toBe('');
        expect(escapeHtml(undefined)).toBe('');
    });

    it('escapes regular expression metacharacters', () => {
        expect(escapeRegExp('a.*b(c)[d]')).toBe('a\\.\\*b\\(c\\)\\[d\\]');
    });

    it('wraps matches in a safe mark element', () => {
        expect(highlightSnippet('الفقه ثم الفقه', 'الفقه')).toBe(
            '<mark class="px-0.5 rounded ">الفقه</mark> ثم <mark class="px-0.5 rounded ">الفقه</mark>',
        );
        expect(highlightSnippet('الفقه', 'الفقه', 'bg-yellow-200')).toContain('bg-yellow-200');
    });

    it('never injects the raw snippet or query into the output', () => {
        const result = highlightSnippet('<script>alert(1)</script>', 'script');

        expect(result).not.toContain('<script>');
        expect(result).toContain('&lt;');
        expect(result).toContain('<mark');
    });

    it('treats regular expression characters in the query literally', () => {
        expect(highlightSnippet('a.*b', '.*')).toBe('a<mark class="px-0.5 rounded ">.*</mark>b');
        expect(highlightSnippet('abc', '.*')).toBe('abc');
    });

    it('returns the escaped snippet for an empty query', () => {
        expect(highlightSnippet('<p>', '   ')).toBe('&lt;p&gt;');
        expect(highlightSnippet('<p>', '')).toBe('&lt;p&gt;');
    });

    it('caps the query length', () => {
        expect(MAX_SEARCH_HIGHLIGHT_QUERY_LENGTH).toBe(120);

        const longQuery = 'a'.repeat(MAX_SEARCH_HIGHLIGHT_QUERY_LENGTH + 50);

        expect(() => highlightSnippet('a', longQuery)).not.toThrow();
        expect(highlightSnippet('a', longQuery)).toBe('a');
    });
});
