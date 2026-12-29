<script setup lang="ts">
// ─── Studio page ─────────────────────────────────────────────────────────
// Thin Inertia entry: receives the Rust StudioPageProps and hands them to the
// full-screen StudioLayout (no AppLayout).

import type { ManuscriptVersionData } from '../../composables/manuscriptStore';
import type { EventRecordingData } from '../../composables/mediaContracts';
import type {
    ContentNode,
    NodeSummary,
    NodeTypeOption,
    StudioEntity,
    VersionSummary,
    VisualMap,
} from '../../composables/studioContracts';

import StudioLayout from './StudioLayout.vue';

defineProps<{
    entity: StudioEntity;
    nodes: NodeSummary[];
    content_node: ContentNode | null;
    editor_content: string;
    full_content: string;
    is_full_view: boolean;
    active_child_id: string | null;
    content_versions: VersionSummary[];
    content_versions_count: number;
    node_types: NodeTypeOption[];
    visual_map: VisualMap;
    manuscript: ManuscriptVersionData | null;
    siblings: ManuscriptVersionData[];
    event_recordings: EventRecordingData[];
    title: string;
}>();
</script>

<template>
    <StudioLayout
        :entity="entity"
        :nodes="nodes"
        :content_node="content_node"
        :editor_content="editor_content"
        :full_content="full_content"
        :is_full_view="is_full_view"
        :active_child_id="active_child_id"
        :content_versions="content_versions"
        :content_versions_count="content_versions_count"
        :node_types="node_types"
        :visual_map="visual_map"
        :manuscript="manuscript"
        :siblings="siblings"
        :event_recordings="event_recordings"
        :title="title"
    />
</template>
