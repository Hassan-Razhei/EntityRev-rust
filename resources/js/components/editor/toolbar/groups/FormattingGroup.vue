<script setup lang="ts">
// ─── Formatting group ───────────────────────────────────────────────────
// Marks installed in the MVP: bold, italic, strike, inline code, plus clear
// formatting. Underline/highlight/sub/superscript extensions are not part
// of the MVP set, so no buttons are rendered for them.

import { useEditorStore } from '../../../../composables/editorStore';
import ToolbarButton from '../ToolbarButton.vue';
import ToolbarDivider from '../ToolbarDivider.vue';

const store = useEditorStore();

const clearFormatting = (): void => {
    store.executeCommand('unsetAllMarks');
    store.executeCommand('clearNodes');
};
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton title="عريض (Ctrl+B)" :active="store.isActive('bold')" @click="store.executeCommand('bold')">
            <span class="font-black leading-none">B</span>
        </ToolbarButton>

        <ToolbarButton title="مائل (Ctrl+I)" :active="store.isActive('italic')" @click="store.executeCommand('italic')">
            <span class="font-serif leading-none italic">I</span>
        </ToolbarButton>

        <ToolbarButton title="شطب" :active="store.isActive('strike')" @click="store.executeCommand('strike')">
            <span class="leading-none line-through">S</span>
        </ToolbarButton>

        <ToolbarButton title="كود مضمّن" :active="store.isActive('code')" @click="store.executeCommand('code')">
            <span class="font-mono text-[10px] leading-none">&lt;/&gt;</span>
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton title="مسح التنسيق" red @click="clearFormatting">
            <span class="text-[10px] leading-none">Tx</span>
        </ToolbarButton>
    </div>
</template>
