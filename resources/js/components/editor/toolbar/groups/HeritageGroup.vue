<script setup lang="ts">
// ─── Heritage group ─────────────────────────────────────────────────────
// Poetry and Quranic verse insertion. Both buttons open the guided modal;
// the modal hands the attributes to the registered Tiptap commands.

import { useEditorPanels } from '../../editorPanels';
import ToolbarButton from '../ToolbarButton.vue';

const { open } = useEditorPanels();
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton title="إدراج بيت شعر" @click="open('poetry')">
            <span class="flex flex-col items-center leading-none">
                <span class="text-[10px] font-bold">═</span>
                <span class="text-[10px] font-bold">═</span>
            </span>
        </ToolbarButton>

        <ToolbarButton title="إدراج آية قرآنية" @click="open('quran')">
            <span class="text-sm font-bold opacity-80">﴿ ﴾</span>
        </ToolbarButton>
    </div>
</template>
