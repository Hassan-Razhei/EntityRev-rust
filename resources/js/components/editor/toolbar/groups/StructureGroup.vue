<script setup lang="ts">
// ─── Structure group ─────────────────────────────────────────────────────
// Paragraph/heading picker. The dropdown keeps the reference behaviour:
// a trigger button, a menu anchored under it and a fixed backdrop that
// closes the menu on any outside click.

import { ref } from 'vue';

import { useEditorStore } from '../../../../composables/editorStore';
import ToolbarButton from '../ToolbarButton.vue';

const store = useEditorStore();
const isOpen = ref(false);

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const;

type HeadingLevel = (typeof HEADING_LEVELS)[number];

const HEADING_LABELS: Record<HeadingLevel, string> = {
    1: 'عنوان رئيسي 1',
    2: 'عنوان فرعي 2',
    3: 'عنوان صغير 3',
    4: 'عنوان مقطع 4',
    5: 'عنوان فرعي 5',
    6: 'عنوان فرعي 6',
};

const setHeading = (level: HeadingLevel): void => {
    store.executeCommand('heading', level);
    isOpen.value = false;
};

const setParagraph = (): void => {
    store.executeCommand('setParagraph');
    isOpen.value = false;
};

const itemClass = (active: boolean): string =>
    active ? 'bg-emerald-500/15 text-emerald-400' : 'text-gray-300 hover:bg-white/10 hover:text-white';
</script>

<template>
    <div class="relative">
        <ToolbarButton title="تنسيق العناوين والفقرات" :active="isOpen" @click="isOpen = !isOpen">
            <span class="text-[11px] leading-none">هيكلية</span>
            <span class="text-[8px] leading-none opacity-60">▾</span>
        </ToolbarButton>

        <template v-if="isOpen">
            <div class="fixed inset-0 z-40" aria-hidden="true" @click="isOpen = false"></div>

            <div
                class="absolute top-full right-0 z-50 mt-1 flex min-w-[170px] flex-col gap-0.5 rounded-lg border border-gray-800 bg-[#1b1b1b] p-1 shadow-2xl"
                role="menu"
                aria-label="تنسيق الهيكلية"
            >
                <button
                    type="button"
                    role="menuitem"
                    class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-right text-xs transition-colors"
                    :class="itemClass(store.isActive('paragraph'))"
                    @click="setParagraph"
                >
                    <span class="w-6 text-center font-serif text-sm leading-none">¶</span>
                    <span>فقرة عادية</span>
                </button>

                <div class="my-0.5 h-px bg-gray-800" />

                <button
                    v-for="level in HEADING_LEVELS"
                    :key="level"
                    type="button"
                    role="menuitem"
                    class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-right text-xs transition-colors"
                    :class="itemClass(store.isActive('heading', { level }))"
                    @click="setHeading(level)"
                >
                    <span class="w-6 text-center font-mono text-[10px] leading-none text-gray-500">H{{ level }}</span>
                    <span>{{ HEADING_LABELS[level] }}</span>
                </button>
            </div>
        </template>
    </div>
</template>
