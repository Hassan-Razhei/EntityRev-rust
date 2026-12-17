// ─── Player source resolution ─────────────────────────────────────────────
// Single authority for the media URL the player loads. Priority: active
// segment file, explicit stream URL, main media file, then an explicit
// unavailable result. There is no sample/demo fallback.

export type PlayerMediaType = 'audio' | 'video';

export interface PlayerSourceMedia {
    stream_url?: string | null;
    file_path?: string | null;
    versions?: Array<{ file_path?: string | null }> | null;
}

export interface PlayerSourceSegment {
    id?: string | number;
    slug?: string;
    file_path?: string | null;
}

export interface PlayerSourceOptions {
    media?: PlayerSourceMedia | null;
    type?: PlayerMediaType;
    activeChildId?: string | number | null;
    segments?: PlayerSourceSegment[];
}

export interface PlayerSource {
    src: string | null;
    unavailable: boolean;
}

/** Encode each path segment, keeping the slashes between them. */
export function encodeMediaPath(path: string): string {
    return path.split('/').map(encodeURIComponent).join('/');
}

/** The Rust streaming route for a media file. */
export function mediaStreamUrl(type: PlayerMediaType, filePath: string): string {
    const streamType = type === 'audio' ? 'audio' : 'video';

    return `/stream/${streamType}/${encodeMediaPath(filePath)}`;
}

/** Resolve the media source for the player. */
export function buildPlayerSource({
    media,
    type = 'video',
    activeChildId = null,
    segments = [],
}: PlayerSourceOptions = {}): PlayerSource {
    if (activeChildId !== null && activeChildId !== undefined && segments.length > 0) {
        const activeSegment = segments.find(
            (segment) => String(segment.id ?? segment.slug ?? '') === String(activeChildId),
        );

        if (activeSegment?.file_path) {
            return { src: mediaStreamUrl(type, activeSegment.file_path), unavailable: false };
        }
    }

    if (media?.stream_url) {
        return { src: media.stream_url, unavailable: false };
    }

    const mainFile = media?.versions?.[0]?.file_path || media?.file_path;

    if (mainFile) {
        return { src: mediaStreamUrl(type, mainFile), unavailable: false };
    }

    return { src: null, unavailable: true };
}
