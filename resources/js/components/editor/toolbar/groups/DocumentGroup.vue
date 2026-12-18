<script setup lang="ts">
// ─── Document group ────────────────────────────────────────────────────
// Whole-document actions: export the current editor snapshot.

import { useEditorPanels } from '../../editorPanels';
import ToolbarButton from '../ToolbarButton.vue';

const { open } = useEditorPanels();
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton title="تصدير المستند" @click="open('export')">
            <span class="text-xs leading-none">⇩</span>
        </ToolbarButton>
    </div>
</template>
