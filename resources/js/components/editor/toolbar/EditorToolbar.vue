<script setup lang="ts">
// ─── Editor toolbar ────────────────────────────────────────────────────
// History, structure, formatting, lists, blocks, insertions, scientific
// marks, heritage nodes, alignment and document actions. Link/image/table
// remain omitted because their extensions are not installed.

import BlockGroup from './groups/BlockGroup.vue';
import DocumentGroup from './groups/DocumentGroup.vue';
import FormattingGroup from './groups/FormattingGroup.vue';
import HeritageGroup from './groups/HeritageGroup.vue';
import HistoryGroup from './groups/HistoryGroup.vue';
import InsertGroup from './groups/InsertGroup.vue';
import ListGroup from './groups/ListGroup.vue';
import ScientificGroup from './groups/ScientificGroup.vue';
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
        <InsertGroup />
        <ToolbarDivider />
        <ScientificGroup />
        <ToolbarDivider />
        <HeritageGroup />
        <ToolbarDivider />
        <TextAlignGroup />
        <ToolbarDivider />
        <DocumentGroup />
    </div>
</template>
