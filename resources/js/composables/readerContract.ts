// ─── Reader/player contract ──────────────────────────────────────────────
// Normalize the timeupdate payload emitted by the player host. Some emitters
// send `{ currentTime, duration }`, legacy callers send a bare number.

export type TimeUpdatePayload = number | { currentTime?: unknown; duration?: unknown } | null | undefined;

export function normalizeTimeUpdate(payload: TimeUpdatePayload): number {
    const raw = typeof payload === 'number' ? payload : payload?.currentTime;
    const value = Number(raw);

    return Number.isFinite(value) ? value : 0;
}
