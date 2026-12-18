<script setup lang="ts">
// ─── Audio segment editor ──────────────────────────────────────────────
// Transcription segments of an audio entity, anchored to their timestamps.
// Adapted from the reference Core/AudioSegmentEditor.vue: the legacy
// v-model-only component now edits real segments through EditorPane.

import type { MediaSegment } from '../../../composables/mediaStore';
import SegmentEditorPanel from './SegmentEditorPanel.vue';
import type { SegmentEditorEmit } from './segmentEditor';

withDefaults(
    defineProps<{
        segments?: MediaSegment[];
        currentTime?: number;
        duration?: number;
        busy?: boolean;
    }>(),
    {
        segments: () => [],
        currentTime: 0,
        duration: 0,
        busy: false,
    },
);

const emit = defineEmits<SegmentEditorEmit>();
</script>

<template>
    <SegmentEditorPanel
        variant="audio"
        :segments="segments"
        :current-time="currentTime"
        :duration="duration"
        :busy="busy"
        @create="(payload) => emit('create', payload)"
        @update="(segment) => emit('update', segment)"
        @delete="(segment) => emit('delete', segment)"
        @seek="(seconds) => emit('seek', seconds)"
        @open="(segment) => emit('open', segment)"
    />
</template>
