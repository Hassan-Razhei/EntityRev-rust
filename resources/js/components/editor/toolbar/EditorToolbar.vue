<script setup lang="ts">
// ─── Editor toolbar ────────────────────────────────────────────────────
// MVP toolbar shell: history, structure, formatting, lists, blocks and
// alignment. Save/close/pin controls live in the Studio header, and the
// Insert/Scientific/Heritage groups are omitted because their commands
// (link, image, table, footnotes, poetry, quran) are not in the MVP.

import BlockGroup from './groups/BlockGroup.vue';
import FormattingGroup from './groups/FormattingGroup.vue';
import HistoryGroup from './groups/HistoryGroup.vue';
import ListGroup from './groups/ListGroup.vue';
import StructureGroup from './groups/StructureGroup.vue';
import TextAlignGroup from './groups/TextAlignGroup.vue';
import ToolbarDivider from './ToolbarDivider.vue';
</script>

<template>
    <div
        class="relative z-20 flex flex-wrap items-center gap-1 border-b border-gray-800 bg-[#1b1b1b] px-3 py-1.5 text-gray-200"
        dir="rtl"
        role="toolbar"
        aria-label="شريط أدوات المحرر"
    >
        <HistoryGroup />
        <ToolbarDivider />
        <StructureGroup />
        <ToolbarDivider />
        <FormattingGroup />
        <ToolbarDivider />
        <ListGroup />
        <ToolbarDivider />
        <BlockGroup />
        <ToolbarDivider />
        <TextAlignGroup />
    </div>
</template>
