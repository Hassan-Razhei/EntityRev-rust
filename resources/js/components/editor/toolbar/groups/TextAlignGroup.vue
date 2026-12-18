<script setup lang="ts">
// ─── Text align group ───────────────────────────────────────────────────
// TextAlign is configured for both node types, so an active state must
// check paragraph and heading. The reference called isActive({ textAlign })
// with a lone attributes object, which Tiptap never matches.

import { useEditorStore } from '../../../../composables/editorStore';
import { TOOLBAR_COMMANDS, type TextAlignment } from '../toolbarItems';
import ToolbarButton from '../ToolbarButton.vue';

const store = useEditorStore();

const isAligned = (alignment: TextAlignment): boolean =>
    store.isActive('paragraph', { textAlign: alignment }) || store.isActive('heading', { textAlign: alignment });

const align = (alignment: TextAlignment): void => {
    store.executeCommand(TOOLBAR_COMMANDS.TEXT_ALIGN, alignment);
};
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton title="محاذاة لليمين" :active="isAligned('right')" @click="align('right')">
            <svg
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                aria-hidden="true"
            >
                <path d="M3 6h18" />
                <path d="M7 12h14" />
                <path d="M3 18h18" />
            </svg>
        </ToolbarButton>

        <ToolbarButton title="توسيط" :active="isAligned('center')" @click="align('center')">
            <svg
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                aria-hidden="true"
            >
                <path d="M3 6h18" />
                <path d="M5 12h14" />
                <path d="M3 18h18" />
            </svg>
        </ToolbarButton>

        <ToolbarButton title="محاذاة لليسار" :active="isAligned('left')" @click="align('left')">
            <svg
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                aria-hidden="true"
            >
                <path d="M3 6h18" />
                <path d="M3 12h14" />
                <path d="M3 18h18" />
            </svg>
        </ToolbarButton>

        <ToolbarButton title="ضبط (Justify)" :active="isAligned('justify')" @click="align('justify')">
            <svg
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                aria-hidden="true"
            >
                <path d="M3 6h18" />
                <path d="M3 12h18" />
                <path d="M3 18h18" />
            </svg>
        </ToolbarButton>
    </div>
</template>
