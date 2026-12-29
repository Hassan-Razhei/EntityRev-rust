// ─── Media contracts ──────────────────────────────────────────────────────
// Recording rows shared by audio/video show pages, the reader and the studio
// player are normalized to player recordings inside the player domain.

export interface RecordingSelection {
    id: string;
    slug: string;
}

export interface EventRecordingData {
    id: string;
    slug: string;
    title: string;
    subtitle: string | null;
    copy_symbol: string | null;
    stream_url: string | null;
    file_path: string | null;
    cover_path: string | null;
    duration_ms: number;
    format: string;
    channels: string | null;
    sample_rate: number | null;
}
