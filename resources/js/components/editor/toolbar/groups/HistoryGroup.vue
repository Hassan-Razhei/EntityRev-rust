<script setup lang="ts">
// ─── History group ───────────────────────────────────────────────────────
// Undo/redo, disabled whenever the editor's history stack is empty.

import { useEditorStore } from '../../../../composables/editorStore';
import { TOOLBAR_COMMANDS } from '../toolbarItems';
import ToolbarButton from '../ToolbarButton.vue';

const store = useEditorStore();
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton
            title="تراجع (Ctrl+Z)"
            :disabled="!store.canUndo"
            @click="store.executeCommand(TOOLBAR_COMMANDS.UNDO)"
        >
            <svg
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="M9 14 4 9l5-5" />
                <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
            </svg>
        </ToolbarButton>

        <ToolbarButton
            title="إعادة (Ctrl+Y)"
            :disabled="!store.canRedo"
            @click="store.executeCommand(TOOLBAR_COMMANDS.REDO)"
        >
            <svg
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="m15 14 5-5-5-5" />
                <path d="M20 9H10a6 6 0 0 0 0 12h3" />
            </svg>
        </ToolbarButton>
    </div>
</template>
