// ─── Media autoplay handoff ───────────────────────────────────────────────
// A copy-symbol click navigates through Inertia; remember which recording
// should start playing once its page mounts.

export const MEDIA_AUTOPLAY_STORAGE_KEY = 'media:autoplay-recording';

export function scheduleMediaAutoplay(id: string): void {
    if (!id) {
        return;
    }

    try {
        sessionStorage.setItem(MEDIA_AUTOPLAY_STORAGE_KEY, id);
    } catch {
        // Storage may be unavailable; navigation still works without autoplay.
    }
}

export function consumeMediaAutoplay(id: string): boolean {
    if (!id) {
        return false;
    }

    try {
        if (sessionStorage.getItem(MEDIA_AUTOPLAY_STORAGE_KEY) !== id) {
            return false;
        }

        sessionStorage.removeItem(MEDIA_AUTOPLAY_STORAGE_KEY);

        return true;
    } catch {
        return false;
    }
}
