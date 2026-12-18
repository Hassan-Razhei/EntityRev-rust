<script setup lang="ts">
// ─── List group ─────────────────────────────────────────────────────────
// Bullet and ordered lists from StarterKit.

import { useEditorStore } from '../../../../composables/editorStore';
import { TOOLBAR_COMMANDS } from '../toolbarItems';
import ToolbarButton from '../ToolbarButton.vue';

const store = useEditorStore();
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton
            title="قائمة نقطية"
            :active="store.isActive(TOOLBAR_COMMANDS.BULLET_LIST)"
            @click="store.executeCommand(TOOLBAR_COMMANDS.BULLET_LIST)"
        >
            <span class="flex items-center gap-1" aria-hidden="true">
                <span class="text-[10px] leading-none">•</span>
                <span class="flex flex-col gap-[2px]">
                    <span class="h-px w-2.5 bg-current"></span>
                    <span class="h-px w-2.5 bg-current"></span>
                    <span class="h-px w-2.5 bg-current"></span>
                </span>
            </span>
        </ToolbarButton>

        <ToolbarButton
            title="قائمة رقمية"
            :active="store.isActive(TOOLBAR_COMMANDS.ORDERED_LIST)"
            @click="store.executeCommand(TOOLBAR_COMMANDS.ORDERED_LIST)"
        >
            <span class="flex items-center gap-1" aria-hidden="true">
                <span class="text-[9px] leading-none">1.</span>
                <span class="flex flex-col gap-[2px]">
                    <span class="h-px w-2.5 bg-current"></span>
                    <span class="h-px w-2.5 bg-current"></span>
                    <span class="h-px w-2.5 bg-current"></span>
                </span>
            </span>
        </ToolbarButton>
    </div>
</template>
