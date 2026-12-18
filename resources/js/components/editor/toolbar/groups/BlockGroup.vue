<script setup lang="ts">
// ─── Block group ────────────────────────────────────────────────────────
// Block-level structures: blockquote, code block and horizontal rule.

import { useEditorStore } from '../../../../composables/editorStore';
import { TOOLBAR_COMMANDS } from '../toolbarItems';
import ToolbarButton from '../ToolbarButton.vue';

const store = useEditorStore();
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton
            title="اقتباس"
            :active="store.isActive(TOOLBAR_COMMANDS.BLOCKQUOTE)"
            @click="store.executeCommand(TOOLBAR_COMMANDS.BLOCKQUOTE)"
        >
            <span class="font-serif text-sm leading-none">❝</span>
        </ToolbarButton>

        <ToolbarButton
            title="كتلة كود"
            :active="store.isActive(TOOLBAR_COMMANDS.CODE_BLOCK)"
            @click="store.executeCommand(TOOLBAR_COMMANDS.CODE_BLOCK)"
        >
            <span class="font-mono text-[10px] leading-none">{ }</span>
        </ToolbarButton>

        <ToolbarButton title="فاصل أفقي" @click="store.executeCommand(TOOLBAR_COMMANDS.HORIZONTAL_RULE)">
            <span class="text-sm leading-none">―</span>
        </ToolbarButton>
    </div>
</template>
