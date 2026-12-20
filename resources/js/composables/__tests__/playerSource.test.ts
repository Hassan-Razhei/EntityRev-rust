import { describe, expect, it } from 'vite-plus/test';

import { buildPlayerSource, encodeMediaPath, mediaImageUrl, mediaStreamUrl } from '../playerSource';

describe('encodeMediaPath', () => {
    it('encodes each path segment and keeps the slashes', () => {
        expect(encodeMediaPath('audio/lecture one/file?.mp3')).toBe('audio/lecture%20one/file%3F.mp3');
        expect(encodeMediaPath('مجلد/درس 1.mp4')).toBe('%D9%85%D8%AC%D9%84%D8%AF/%D8%AF%D8%B1%D8%B3%201.mp4');
        expect(encodeMediaPath('plain.mp3')).toBe('plain.mp3');
    });
});

describe('mediaStreamUrl', () => {
    it('builds the audio streaming route with encoded segments', () => {
        expect(mediaStreamUrl('audio', 'audio/lesson 1.mp3')).toBe('/stream/audio/audio/lesson%201.mp3');
    });

    it('builds the video streaming route with encoded segments', () => {
        expect(mediaStreamUrl('video', 'videos/clip#1.mp4')).toBe('/stream/video/videos/clip%231.mp4');
        expect(mediaStreamUrl('video', 'clip.mp4')).toBe('/stream/video/clip.mp4');
    });
});

describe('mediaImageUrl', () => {
    it('returns null for missing or blank paths', () => {
        expect(mediaImageUrl()).toBeNull();
        expect(mediaImageUrl(null)).toBeNull();
        expect(mediaImageUrl('')).toBeNull();
        expect(mediaImageUrl('   ')).toBeNull();
    });

    it('builds the image streaming route with encoded segments', () => {
        expect(mediaImageUrl('covers/lesson 1.jpg')).toBe('/stream/image/covers/lesson%201.jpg');
        expect(mediaImageUrl('أغلفة/غلاف.jpg')).toBe(
            '/stream/image/%D8%A3%D8%BA%D9%84%D9%81%D8%A9/%D8%BA%D9%84%D8%A7%D9%81.jpg',
        );
    });

    it('keeps absolute and root-relative image URLs intact', () => {
        expect(mediaImageUrl('https://cdn.example.test/cover.jpg')).toBe('https://cdn.example.test/cover.jpg');
        expect(mediaImageUrl('/storage/cover.jpg')).toBe('/storage/cover.jpg');
    });

    it('rejects traversal segments and protocol-relative URLs', () => {
        expect(mediaImageUrl('../secret.jpg')).toBeNull();
        expect(mediaImageUrl('covers/../../secret.jpg')).toBeNull();
        expect(mediaImageUrl('//evil.example.test/cover.jpg')).toBeNull();
    });
});

describe('buildPlayerSource', () => {
    it('reports unavailable without any media or arguments', () => {
        expect(buildPlayerSource()).toEqual({ src: null, unavailable: true });
        expect(buildPlayerSource({ media: null })).toEqual({ src: null, unavailable: true });
    });

    it('reports unavailable when the media has no usable path', () => {
        const result = buildPlayerSource({
            media: { stream_url: null, file_path: null, versions: [] },
            type: 'video',
        });

        expect(result).toEqual({ src: null, unavailable: true });
    });

    it('does not fall back to a demo or external sample source', () => {
        const result = buildPlayerSource({ type: 'audio' });

        expect(result.src).toBeNull();
        expect(result.unavailable).toBe(true);
    });

    it('prefers the active segment file by id over every media source', () => {
        const result = buildPlayerSource({
            media: {
                stream_url: 'https://cdn.example.test/main.mp4',
                file_path: 'main.mp4',
                versions: [{ file_path: 'version.mp4' }],
            },
            type: 'video',
            activeChildId: 'seg-1',
            segments: [
                { id: 'seg-1', slug: 'intro', file_path: 'segment one.mp4' },
                { id: 'seg-2', slug: 'other', file_path: 'other.mp4' },
            ],
        });

        expect(result).toEqual({
            src: '/stream/video/segment%20one.mp4',
            unavailable: false,
        });
    });

    it('finds the active segment by slug when the id does not match', () => {
        const result = buildPlayerSource({
            media: { file_path: 'main.mp3' },
            type: 'audio',
            activeChildId: 'intro',
            segments: [{ slug: 'intro', file_path: 'intro.mp3' }],
        });

        expect(result).toEqual({ src: '/stream/audio/intro.mp3', unavailable: false });
    });

    it('falls back to the stream URL when the active segment has no file', () => {
        const result = buildPlayerSource({
            media: { stream_url: 'https://cdn.example.test/lesson.mp3', file_path: 'lesson.mp3' },
            type: 'audio',
            activeChildId: 'seg-1',
            segments: [{ id: 'seg-1', slug: 'intro' }],
        });

        expect(result).toEqual({ src: 'https://cdn.example.test/lesson.mp3', unavailable: false });
    });

    it('falls back to the main media when the active child is unknown', () => {
        const result = buildPlayerSource({
            media: { file_path: 'main.mp4' },
            type: 'video',
            activeChildId: 'missing',
            segments: [{ id: 'seg-1', file_path: 'segment.mp4' }],
        });

        expect(result).toEqual({ src: '/stream/video/main.mp4', unavailable: false });
    });

    it('uses the explicit stream URL before any file path', () => {
        const result = buildPlayerSource({
            media: {
                stream_url: 'https://cdn.example.test/stream.mp4',
                file_path: 'main.mp4',
                versions: [{ file_path: 'version.mp4' }],
            },
            type: 'video',
        });

        expect(result).toEqual({ src: 'https://cdn.example.test/stream.mp4', unavailable: false });
    });

    it('uses the first version file before the main file path', () => {
        const result = buildPlayerSource({
            media: {
                file_path: 'main.mp4',
                versions: [{ file_path: 'versions/v1.mp4' }],
            },
            type: 'video',
        });

        expect(result).toEqual({ src: '/stream/video/versions/v1.mp4', unavailable: false });
    });

    it('falls back to the main file path when the first version has no file', () => {
        const result = buildPlayerSource({
            media: {
                file_path: 'main.mp3',
                versions: [{ file_path: null }],
            },
            type: 'audio',
        });

        expect(result).toEqual({ src: '/stream/audio/main.mp3', unavailable: false });
    });

    it('ignores an active segment match when no segments are provided', () => {
        const result = buildPlayerSource({
            media: { file_path: 'main.mp4' },
            type: 'video',
            activeChildId: 'seg-1',
            segments: [],
        });

        expect(result).toEqual({ src: '/stream/video/main.mp4', unavailable: false });
    });

    it('matches numeric and string ids interchangeably', () => {
        const result = buildPlayerSource({
            media: { file_path: 'main.mp4' },
            type: 'video',
            activeChildId: 42,
            segments: [{ id: '42', file_path: 'forty-two.mp4' }],
        });

        expect(result).toEqual({ src: '/stream/video/forty-two.mp4', unavailable: false });
    });
});
