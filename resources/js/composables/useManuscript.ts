// ─── Manuscripter logic ───────────────────────────────────────────────────
// Pure helpers shared by the viewer components: filename parsing and the
// RTL-aware split-pane resize maths.

export interface ResizeResult {
    newCurrent: number;
    newNext: number;
}

/** Safely extracts a clean filename from a URL, returning `N/A` when it has none. */
export function parseFilename(url: string | null | undefined): string {
    if (!url || typeof url !== 'string') {
        return 'N/A';
    }

    try {
        const parts = url.split('/');
        const file = parts.pop();

        if (!file) {
            return 'N/A';
        }

        return file.split('.')[0] || 'N/A';
    } catch {
        return 'N/A';
    }
}

/**
 * Calculates the new panel widths while a compare divider is dragged.
 *
 * In RTL, moving left (negative X) grows the panel at `index` and shrinks the
 * panel after it. Returns `null` when either panel would fall under 10%.
 */
export function calculateResize(
    movementX: number,
    containerWidth: number,
    currentWidth: number,
    nextWidth: number,
): ResizeResult | null {
    if (!Number.isFinite(containerWidth) || containerWidth <= 0) {
        return null;
    }

    const deltaPercent = (-movementX / containerWidth) * 100;
    const newCurrent = currentWidth + deltaPercent;
    const newNext = nextWidth - deltaPercent;

    if (newCurrent < 10 || newNext < 10) {
        return null;
    }

    return { newCurrent, newNext };
}

/** Composable wrapper kept for parity with the reference module. */
export function useManuscript() {
    return { parseFilename, calculateResize };
}
