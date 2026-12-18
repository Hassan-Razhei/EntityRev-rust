<script setup lang="ts">
// ─── Scientific group ───────────────────────────────────────────────────
// Scholarly annotations: the footnote marker. Its body is edited in the
// footnote modal after the marker is inserted (or by clicking the marker).

import { useEditorStore } from '../../../../composables/editorStore';
import { insertFootnoteMark } from '../../footnotes/FootnoteExtension';
import { FOOTNOTE_TYPES } from '../../footnotes/footnoteTypes';
import ToolbarButton from '../ToolbarButton.vue';

const store = useEditorStore();

const addFootnote = (): void => {
    insertFootnoteMark(store.editor, { type: FOOTNOTE_TYPES.COMMENT });
};
</script>

<template>
    <div class="flex items-center gap-0.5">
        <ToolbarButton title="إضافة حاشية علمية" :active="store.isActive('scientificFootnote')" @click="addFootnote">
            <span class="font-serif text-xs font-bold leading-none opacity-70">1</span>
            <sup class="text-[8px] leading-none">ح</sup>
        </ToolbarButton>
    </div>
</template>
