// ─── Event recordings ─────────────────────────────────────────────────────
// Normalize backend EventRecording rows into the shape the shared player needs
// to switch playback between copies of the same event.

import type { EventRecordingData } from './mediaContracts';
import { buildPlayerSource, mediaImageUrl, type PlayerMediaType } from './playerSource';

export type { EventRecordingData } from './mediaContracts';

export interface PlayerRecording {
    id: string;
    slug: string;
    copy_symbol: string;
    title: string;
    subtitle: string | null;
    src: string | null;
    poster: string | null;
    durationHint: number | null;
    formatLabel: string | null;
    channelsLabel: string | null;
    sampleRateLabel: string | null;
}

export function toPlayerRecordings(
    recordings: readonly EventRecordingData[] | null | undefined,
    type: PlayerMediaType,
): PlayerRecording[] {
    if (!recordings?.length) {
        return [];
    }

    return recordings
        .map((recording) => {
            const symbol = recording.copy_symbol?.trim() ?? '';

            if (!symbol) {
                return null;
            }

            const source = buildPlayerSource({
                media: { stream_url: recording.stream_url, file_path: recording.file_path },
                type,
            });

            return {
                id: recording.id,
                slug: recording.slug,
                copy_symbol: symbol,
                title: recording.title,
                subtitle: recording.subtitle,
                src: source.src,
                poster: mediaImageUrl(recording.cover_path),
                durationHint: recording.duration_ms > 0 ? recording.duration_ms / 1000 : null,
                formatLabel: recording.format?.trim() || null,
                channelsLabel: type === 'audio' ? recording.channels : null,
                sampleRateLabel: type === 'audio' && recording.sample_rate ? `${recording.sample_rate} Hz` : null,
            };
        })
        .filter((recording): recording is PlayerRecording => recording !== null);
}
