// ─── Resource index helpers ─────────────────────────────────────────────────
// Shared types and safe label formatting for the server-paginated CRUD index
// pages. Paginator labels arrive as HTML from the framework; they are reduced
// to plain text before rendering so page templates never need `v-html`.

import { usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

export interface PaginatorLink {
    url: string | null;
    label: string;
    active: boolean;
}

export interface Paginator<T> {
    data: T[];
    links: PaginatorLink[];
    total: number;
}

const ENTITIES: Record<string, string> = {
    '&laquo;': '«',
    '&raquo;': '»',
    '&amp;': '&',
    '&nbsp;': ' ',
    '&#039;': "'",
    '&quot;': '"',
};

/** Turn a framework paginator label into a safe, readable Arabic label. */
export function paginatorLabel(raw: string): string {
    const text = raw
        .replace(/<[^>]*>/g, '')
        .replace(/&(?:laquo|raquo|amp|nbsp|#039|quot);/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? entity)
        .replace(/\s+/g, ' ')
        .trim();
    const normalized = text.toLowerCase();

    if (normalized.includes('previous') || normalized === '«' || normalized === '‹') {
        return 'السابق';
    }

    if (normalized.includes('next') || normalized === '»' || normalized === '›') {
        return 'التالي';
    }

    return text;
}

export interface IndexColumn {
    key: string;
    label: string;
    headerClass?: string;
    cellClass?: string;
}

export interface ResourceAuthUser {
    id?: string;
    role?: string;
    can?: {
        curate_metadata?: boolean;
        soft_delete?: boolean;
        access_studio?: boolean;
        [key: string]: boolean | undefined;
    };
}

/** Auth helpers shared by the resource CRUD screens. */
export function useResourceAuth() {
    const page = usePage<{ auth?: { user?: ResourceAuthUser | null } }>();
    const user = computed<ResourceAuthUser | null>(() => page.props.auth?.user ?? null);
    const canCurate = computed(() => user.value?.can?.curate_metadata !== false);
    const canSoftDelete = computed(() => user.value?.can?.soft_delete === true);

    return { user, canCurate, canSoftDelete };
}
