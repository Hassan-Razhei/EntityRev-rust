<script setup lang="ts">
// ─── Block group ────────────────────────────────────────────────────────
// Block-level structures: blockquote, code block and horizontal rule.

import { useEditorStore } from '../../../../composables/editorStore';
import ToolbarButton from '../ToolbarButton.vue';

const store = useEditorStore();
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton
            title="اقتباس"
            :active="store.isActive('blockquote')"
            @click="store.executeCommand('blockquote')"
        >
            <span class="font-serif text-sm leading-none">❝</span>
        </ToolbarButton>

        <ToolbarButton
            title="كتلة كود"
            :active="store.isActive('codeBlock')"
            @click="store.executeCommand('codeBlock')"
        >
            <span class="font-mono text-[10px] leading-none">{ }</span>
        </ToolbarButton>

        <ToolbarButton title="فاصل أفقي" @click="store.executeCommand('horizontalRule')">
            <span class="text-sm leading-none">―</span>
        </ToolbarButton>
    </div>
</template>
