// ─── System endpoints ───────────────────────────────────────────────────────
// Shared client for the whitelisted system command and file browser endpoints
// under /api/system in src/http/handlers/system.rs.

export { csrfToken, failureMessage, request } from './useHttp';

/** What a whitelisted system command returns. */
export interface CommandOutput {
    command: string;
    label: string;
    output: string;
}
