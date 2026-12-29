// @vitest-environment happy-dom
import { describe, expect, it } from 'vite-plus/test';

import { toPlayerRecordings, type EventRecordingData } from '../playerRecordings';

const recording = (overrides: Partial<EventRecordingData> = {}): EventRecordingData => ({
    id: 'rec-1',
    slug: 'rec-one',
    title: 'Recording One',
    subtitle: 'Subtitle One',
    copy_symbol: '001',
    stream_url: null,
    file_path: 'audio/lesson one.mp3',
    cover_path: 'covers/cover one.jpg',
    duration_ms: 65_000,
    format: 'mp3',
    channels: 'Stereo',
    sample_rate: 44_100,
    ...overrides,
});

describe('toPlayerRecordings', () => {
    it('maps audio recordings with resolved sources, poster, duration and labels', () => {
        const result = toPlayerRecordings([recording()], 'audio');

        expect(result).toEqual([
            {
                id: 'rec-1',
                slug: 'rec-one',
                copy_symbol: '001',
                title: 'Recording One',
                subtitle: 'Subtitle One',
                src: '/stream/audio/audio/lesson%20one.mp3',
                poster: '/stream/image/covers/cover%20one.jpg',
                durationHint: 65,
                formatLabel: 'mp3',
                channelsLabel: 'Stereo',
                sampleRateLabel: '44100 Hz',
            },
        ]);
    });

    it('prefers stream_url, skips blank copy symbols and keeps video labels audio-free', () => {
        const result = toPlayerRecordings(
            [
                recording({ id: 'blank', copy_symbol: '   ', stream_url: 'https://cdn.example.test/ignored.mp3' }),
                recording({
                    id: 'streamed',
                    copy_symbol: ' 002 ',
                    stream_url: 'https://cdn.example.test/lesson.mp4',
                    file_path: null,
                    duration_ms: 0,
                    format: 'MP4',
                }),
            ],
            'video',
        );

        expect(result).toHaveLength(1);
        expect(result[0]).toMatchObject({
            id: 'streamed',
            copy_symbol: '002',
            src: 'https://cdn.example.test/lesson.mp4',
            durationHint: null,
            formatLabel: 'MP4',
            channelsLabel: null,
            sampleRateLabel: null,
        });
    });
});
