<script setup lang="ts">
// ─── Formatting group ───────────────────────────────────────────────────
// Marks installed in the MVP: bold, italic, strike, inline code, plus clear
// formatting. Underline/highlight/sub/superscript extensions are not part
// of the MVP set, so no buttons are rendered for them.

import { useEditorStore } from '../../../../composables/editorStore';
import { TOOLBAR_COMMANDS } from '../toolbarItems';
import ToolbarButton from '../ToolbarButton.vue';
import ToolbarDivider from '../ToolbarDivider.vue';

const store = useEditorStore();

const clearFormatting = (): void => {
    store.executeCommand(TOOLBAR_COMMANDS.UNSET_ALL_MARKS);
    store.executeCommand(TOOLBAR_COMMANDS.CLEAR_NODES);
};
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton
            title="عريض (Ctrl+B)"
            :active="store.isActive(TOOLBAR_COMMANDS.BOLD)"
            @click="store.executeCommand(TOOLBAR_COMMANDS.BOLD)"
        >
            <span class="font-black leading-none">B</span>
        </ToolbarButton>

        <ToolbarButton
            title="مائل (Ctrl+I)"
            :active="store.isActive(TOOLBAR_COMMANDS.ITALIC)"
            @click="store.executeCommand(TOOLBAR_COMMANDS.ITALIC)"
        >
            <span class="font-serif leading-none italic">I</span>
        </ToolbarButton>

        <ToolbarButton
            title="شطب"
            :active="store.isActive(TOOLBAR_COMMANDS.STRIKE)"
            @click="store.executeCommand(TOOLBAR_COMMANDS.STRIKE)"
        >
            <span class="leading-none line-through">S</span>
        </ToolbarButton>

        <ToolbarButton
            title="كود مضمّن"
            :active="store.isActive(TOOLBAR_COMMANDS.CODE)"
            @click="store.executeCommand(TOOLBAR_COMMANDS.CODE)"
        >
            <span class="font-mono text-[10px] leading-none">&lt;/&gt;</span>
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton title="مسح التنسيق" red @click="clearFormatting">
            <span class="text-[10px] leading-none">Tx</span>
        </ToolbarButton>
    </div>
</template>
