// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vite-plus/test';

import { MEDIA_AUTOPLAY_STORAGE_KEY, consumeMediaAutoplay, scheduleMediaAutoplay } from '../mediaAutoplay';

afterEach(() => {
    sessionStorage.clear();
});

describe('media autoplay handoff', () => {
    it('schedules an id and consumes it once', () => {
        scheduleMediaAutoplay('rec-2');

        expect(sessionStorage.getItem(MEDIA_AUTOPLAY_STORAGE_KEY)).toBe('rec-2');
        expect(consumeMediaAutoplay('rec-1')).toBe(false);
        expect(consumeMediaAutoplay('rec-2')).toBe(true);
        expect(consumeMediaAutoplay('rec-2')).toBe(false);
        expect(sessionStorage.getItem(MEDIA_AUTOPLAY_STORAGE_KEY)).toBeNull();
    });

    it('ignores blank ids and overwrites a previous target', () => {
        scheduleMediaAutoplay('');
        expect(sessionStorage.getItem(MEDIA_AUTOPLAY_STORAGE_KEY)).toBeNull();

        scheduleMediaAutoplay('rec-1');
        scheduleMediaAutoplay('rec-2');

        expect(consumeMediaAutoplay('')).toBe(false);
        expect(consumeMediaAutoplay('rec-1')).toBe(false);
        expect(consumeMediaAutoplay('rec-2')).toBe(true);
    });
});
