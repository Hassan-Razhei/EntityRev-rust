// ─── Footnote vocabulary ──────────────────────────────────────────────────
// TypeScript port of the reference Core/Constants/footnoteTypes.js. The
// persisted values are part of the content contract: legacy documents may
// still carry `normal`/`scholarly`, so normalization never drops a type.

export const FOOTNOTE_TYPES = {
    TAHQIQ: 'tahqiq',
    SHARH: 'sharh',
    TAKHRIJ: 'takhrij',
    COMMENT: 'comment',
} as const;

export type FootnoteType = (typeof FOOTNOTE_TYPES)[keyof typeof FOOTNOTE_TYPES];

export const FOOTNOTE_TYPE_VALUES: FootnoteType[] = Object.values(FOOTNOTE_TYPES);

export const FOOTNOTE_LABELS: Record<FootnoteType, string> = {
    [FOOTNOTE_TYPES.TAHQIQ]: 'تحقيق',
    [FOOTNOTE_TYPES.SHARH]: 'شرح',
    [FOOTNOTE_TYPES.TAKHRIJ]: 'تخريج',
    [FOOTNOTE_TYPES.COMMENT]: 'تعليق',
};

const LEGACY_TYPE_MAP: Record<string, FootnoteType> = {
    normal: FOOTNOTE_TYPES.COMMENT,
    scholarly: FOOTNOTE_TYPES.TAHQIQ,
};

/** Normalize persisted or legacy footnote type values to the current vocabulary. */
export function normalizeFootnoteType(type: unknown): FootnoteType {
    const value = typeof type === 'string' ? type.trim() : '';

    if ((FOOTNOTE_TYPE_VALUES as string[]).includes(value)) {
        return value as FootnoteType;
    }

    return LEGACY_TYPE_MAP[value] ?? FOOTNOTE_TYPES.COMMENT;
}
