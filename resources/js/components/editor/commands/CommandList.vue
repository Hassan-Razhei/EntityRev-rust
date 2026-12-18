<script setup lang="ts">
// ─── Slash command list ──────────────────────────────────────────────────
// Fixed-position panel for the suggestion plugin. Keyboard selection lives
// in the plugin; this component only renders state and handles pointer picks.

import { computed, type CSSProperties } from 'vue';

import { useCommandMenu } from './commandMenu';

const menu = useCommandMenu();

const style = computed<CSSProperties>(() => {
    const rect = menu.rect;

    if (!rect) {
        return { display: 'none' };
    }

    // Prefer opening below the caret, flip above when the viewport is short.
    const estimatedHeight = 280;
    const openUp = rect.bottom + estimatedHeight > window.innerHeight;

    return openUp
        ? {
              left: `${rect.left}px`,
              bottom: `${window.innerHeight - rect.top + 4}px`,
          }
        : {
              left: `${rect.left}px`,
              top: `${rect.bottom + 4}px`,
          };
});
</script>

<template>
    <div
        v-if="menu.isOpen"
        class="fixed z-50 max-h-72 w-56 overflow-y-auto rounded-lg border border-gray-700 bg-[#1b1b1b] p-1 shadow-2xl"
        :style="style"
        dir="rtl"
        role="listbox"
        aria-label="أوامر الشرطة المائلة"
    >
        <p v-if="menu.items.length === 0" class="px-2 py-1.5 text-[11px] text-gray-500">لا توجد أوامر مطابقة.</p>

        <button
            v-for="(item, index) in menu.items"
            :key="item.title"
            type="button"
            role="option"
            :aria-selected="index === menu.selectedIndex"
            class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-right text-xs transition"
            :class="
                index === menu.selectedIndex
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'text-gray-300 hover:bg-white/10 hover:text-white'
            "
            @mousedown.prevent
            @click="menu.select(index)"
        >
            <span class="w-5 shrink-0 text-center font-mono text-[11px] text-gray-500">{{ item.icon }}</span>
            <span class="truncate">{{ item.title }}</span>
        </button>
    </div>
</template>
