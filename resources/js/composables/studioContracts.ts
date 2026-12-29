// ─── Studio contracts ───────────────────────────────────────────────────────
// These types mirror the snake_case JSON the Rust backend serializes from
// src/models/content_node.rs and src/http/handlers/studio/editor.rs.

/** Row kinds a content node may have, matching ContentNodeKind's kebab-case values. */
export const CONTENT_NODE_TYPES = [
    'sub-book',
    'volume',
    'part',
    'bab',
    'chapter',
    'folio',
    'page',
    'segment',
    'scene',
] as const;

export type ContentNodeType = (typeof CONTENT_NODE_TYPES)[number];

const ALLOWED_CONTENT_NODE_TYPES: ReadonlySet<string> = new Set(CONTENT_NODE_TYPES);

/** Whether a value is one of the persisted content node kinds. */
export function isAllowedContentNodeType(type: unknown): type is ContentNodeType {
    return typeof type === 'string' && ALLOWED_CONTENT_NODE_TYPES.has(type);
}

/**
 * Filter a backend `visual_map` down to the persisted node kinds.
 *
 * Unknown keys (editor-only node types, typos) are dropped, and allowed
 * entries keep their configuration untouched.
 */
export function allowedVisualMap(visualMap: Record<string, unknown> | null | undefined): Record<string, unknown> {
    if (!visualMap || typeof visualMap !== 'object' || Array.isArray(visualMap)) {
        return {};
    }

    const filteredMap: Record<string, unknown> = {};

    for (const type of CONTENT_NODE_TYPES) {
        if (Object.prototype.hasOwnProperty.call(visualMap, type)) {
            filteredMap[type] = visualMap[type];
        }
    }

    return filteredMap;
}

/** Lease lifetime of a studio or document lock, in seconds. */
export const STUDIO_LOCK_TTL_SECONDS = 45 as const;

/** How often a held lock is renewed, in seconds. */
export const STUDIO_LOCK_HEARTBEAT_SECONDS = 30 as const;

/** The four archivable entity families the studio edits. */
export type StudioEntityType = 'book' | 'manuscript' | 'audio' | 'video';

/** The uniform entity shape the studio pages receive. */
export interface StudioEntity {
    id: string;
    entity_type: StudioEntityType;
    title: string;
    subtitle: string | null;
    original_title: string | null;
    copy_symbol: string | null;
    slug: string;
    label: string;
    is_media: boolean;
    duration_ms: number | null;
    stream_url: string | null;
    file_path: string | null;
}

/** One node of the editor tree, without its full content. */
export interface NodeSummary {
    id: string;
    parent_id: string | null;
    title: string;
    slug: string;
    node_type: ContentNodeType;
    node_type_label: string;
    order: number;
    depth: number;
    is_leaf: boolean;
    start_ms: number | null;
    end_ms: number | null;
    content_hash: string | null;
}

/**
 * One row of an entity's content tree as the studio editor receives it.
 *
 * Only `id` is required: the studio also builds lightweight in-memory nodes
 * (the `full` view, local media segments) that never touch the database.
 */
export interface ContentNode {
    id: string;
    title?: string;
    node_type?: ContentNodeType;
    slug?: string;
    canonical_urn?: string | null;
    entity_type?: StudioEntityType;
    entity_id?: string;
    parent_id?: string | null;
    depth?: number;
    is_leaf?: boolean;
    order?: number;
    folio_number?: number | null;
    folio_side?: string | null;
    page_number?: number | null;
    start_ms?: number | null;
    end_ms?: number | null;
    word_count?: number;
    char_count?: number;
    reading_time_minutes?: number | string;
    content_hash?: string | null;
    content_html?: string | null;
    plain_text?: string | null;
    content_json?: unknown;
    metadata?: Record<string, unknown>;
    transcription_status?: string;
    is_manually_edited?: boolean;
    last_editor_id?: string | null;
    created_at?: string;
    updated_at?: string;
    deleted_at?: string | null;
    /** Aggregated editor content, added by the editor store. */
    content?: string;
    /** Legacy aliases kept for the studio UI. */
    html_content?: string | null;
    /** Legacy alias of the primary key kept for the studio UI. */
    _id?: string;
    /** Marks locally created, unsaved media segments. */
    isEphemeral?: boolean;
}

/** A light revision row for the versions panel. */
export interface VersionSummary {
    version_number: number;
    created_at: string;
    change_summary: string | null;
    title: string;
    word_count: number;
    char_count: number;
    content_hash: string;
}

/** A node kind an entity may add, for the editor's type menu. */
export interface NodeTypeOption {
    value: ContentNodeType;
    label: string;
}

/** One entry of the backend `visual_map` describing how a node kind renders. */
export interface VisualMapEntry {
    tag: string;
    behavior: 'container' | 'marker';
    label: string;
}

/** The visual map of node kinds an entity may add, keyed by content node type. */
export type VisualMap = Record<string, VisualMapEntry | undefined>;

/** The lease returned after acquiring or renewing a node lock. */
export interface StudioLockPayload {
    lock_token: string;
    expires_at: string;
    heartbeat_interval: number;
}

/** The `423 Locked` body shared by every lock-aware endpoint. */
export interface StudioLockConflict {
    message: string;
    code: 'lock_conflict';
    locked_by: string | null;
    expires_at: string | null;
}

/** The lease returned after acquiring or renewing a document lock. */
export interface DocumentLockPayload {
    lock_token: string;
    expires_at: string;
    heartbeat_interval: number;
    scope: string;
    entity_type: StudioEntityType;
    entity_id: string;
}
